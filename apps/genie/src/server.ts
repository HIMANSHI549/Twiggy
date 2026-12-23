import "dotenv/config";
import { createGenieApp } from "./app.js";
import { loadGenieConfig } from "./config/env.js";

const config = loadGenieConfig();
const app = createGenieApp();

app.listen(config.GENIE_PORT, () => {
  console.log(`Twiggy Genie listening on port ${config.GENIE_PORT}`);
});
