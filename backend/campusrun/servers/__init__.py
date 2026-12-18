"""The five simulated MCP servers, by the last segment of their URL (https://mcp.swiggy.com/<name>)."""
from . import campusrun, dineout, food, im, scenes

SERVERS = {"food": food.food, "im": im.im, "dineout": dineout.dineout, "scenes": scenes.scenes, "campusrun": campusrun.campusrun}
