import { createMcpApp } from "./app.js";
import { mcpPort } from "./config.js";

const port = mcpPort();
const app = createMcpApp();
app.listen(port, () => {
  console.log(`Twiggy MCP server listening on port ${port} at /mcp`);
});
