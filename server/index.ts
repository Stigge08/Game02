import { listen } from "colyseus";
import { DEFAULT_SERVER_PORT } from "../shared/protocol.js";
import { server } from "./app.config.js";
import { officialMapCatalog } from "./officialMaps.js";

const port = Number(process.env.PORT ?? DEFAULT_SERVER_PORT);
officialMapCatalog();
await listen(server, port);
console.log(`Game server listening on ws://localhost:${port}`);
