"""A simulated MCP server that speaks JSON-RPC 2.0 over Streamable HTTP, like Swiggy's servers at mcp.swiggy.com.
handle(raw_body, ctx) -> (status, headers, body). Port of frontend/src/mcp/sim/base.js.

Tool results follow Swiggy's conventions: a text block holding {"success", "data", "message"} and, for servers that
support it, the same data as structuredContent. Failures come back as isError results with a report link."""
import json
import secrets

from .jsutil import UNDEF, dumps


class ToolFail(Exception):
    """A tool-level failure the model should see (isError result), not a protocol error."""


def ok(data, message=None):
    return data, message


class Param:
    __slots__ = ("type", "required", "description")

    def __init__(self, type_, required=False, description=""):
        self.type, self.required, self.description = type_, required, description


S, N, B, O, A = "string", "number", "boolean", "object", "array"


def p(type_, required=False, description=""):
    return Param(type_, required, description)


class Tool:
    def __init__(self, name, run, params=None, description="", mutating=False, destructive=False, title=None):
        self.name, self.run, self.params, self.description = name, run, params or {}, description
        self.mutating, self.destructive, self.title = mutating, destructive, title


class Ctx:
    """What a tool sees: the visitor's World and their virtual time (epoch ms)."""

    def __init__(self, world, now):
        self.world, self.now = world, now


class VirtualServer:
    def __init__(self, name, title, tools, version="2026.11", structured=True, sse=False, instructions=""):
        self.name, self.title, self.version = name, title, version
        self.structured, self.sse, self.instructions = structured, sse, instructions
        self.tools = {t.name: t for t in tools}

    def schema_for(self, tool):
        properties, required = {}, []
        for k, v in tool.params.items():
            properties[k] = {"type": v.type, "description": v.description or ""}
            if v.required:
                required.append(k)
        return {"type": "object", "properties": properties, "required": required}

    def reply(self, msg_id, result, status=200, sse=False, extra_headers=None):
        msg = {"jsonrpc": "2.0", "id": msg_id}
        if isinstance(result, dict) and "error" in result:
            msg["error"] = result["error"]
        else:
            msg["result"] = result
        headers = dict(extra_headers or {})
        if sse:
            headers["content-type"] = "text/event-stream"
            return status, headers, f"event: message\ndata: {dumps(msg)}\n\n"
        headers["content-type"] = "application/json"
        return status, headers, dumps(msg)

    def handle(self, raw_body, ctx):
        try:
            m = json.loads(raw_body)
        except (ValueError, TypeError):
            return self.reply(None, {"error": {"code": -32700, "message": "Parse error"}}, status=400)
        if not isinstance(m, dict):
            return self.reply(None, {"error": {"code": -32600, "message": "Invalid Request"}}, status=400)
        if "id" not in m:
            return 202, {}, ""  # notification
        mid, method, params = m["id"], m.get("method"), m.get("params") or {}
        if method == "initialize":
            return self.reply(mid, {
                "protocolVersion": params.get("protocolVersion") or "2025-06-18",
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": {"name": f"swiggy-{self.name}", "title": self.title, "version": self.version},
                "instructions": self.instructions,
            }, extra_headers={"mcp-session-id": f"sim-{self.name}-{secrets.token_hex(6)}"})
        if method == "tools/list":
            return self.reply(mid, {"tools": [{
                "name": t.name, "title": t.title or t.name, "description": t.description, "inputSchema": self.schema_for(t),
                "annotations": {"readOnlyHint": not t.mutating, "destructiveHint": bool(t.destructive)},
            } for t in self.tools.values()]})
        if method == "tools/call":
            name = params.get("name")
            args = params.get("arguments") or {}
            tool = self.tools.get(name)
            if not tool:
                return self.reply(mid, {"error": {"code": -32602, "message": f"Unknown tool: {name}"}})
            if not isinstance(args, dict):
                return self.reply(mid, {"error": {"code": -32602, "message": "arguments must be an object"}})
            for k, v in tool.params.items():
                if v.required and (args.get(k) is None or args.get(k) == ""):
                    return self.reply(mid, self.wrap_fail(f"Missing required parameter: {k}"), sse=self.sse)
            try:
                data, message = tool.run(ctx, args)
                return self.reply(mid, self.wrap(data, message), sse=self.sse)
            except ToolFail as e:
                return self.reply(mid, self.wrap_fail(str(e)), sse=self.sse)
            except Exception as e:  # noqa: BLE001 - reported to the client as a JSON-RPC internal error
                return self.reply(mid, {"error": {"code": -32603, "message": f"Internal error: {e}"}})
        if method == "ping":
            return self.reply(mid, {})
        return self.reply(mid, {"error": {"code": -32601, "message": f"Method not found: {method}"}})

    def wrap(self, data, message):
        envelope = {"success": True, "data": data}
        if message:
            envelope["message"] = message
        res = {"content": [{"type": "text", "text": dumps(envelope)}]}
        if self.structured:
            res["structuredContent"] = data  # UNDEF drops the key, like JSON.stringify
        return res

    @staticmethod
    def wrap_fail(message):
        return {"content": [{"type": "text", "text": dumps({"success": False, "error": {"message": message, "reportLink": "https://mcp.swiggy.com/builders/docs/support"}})}], "isError": True}
