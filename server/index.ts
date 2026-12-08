import { listen } from "colyseus";
import { DEFAULT_SERVER_PORT } from "../shared/protocol.js";
import { server } from "./app.config.js";

const port = Number(process.env.PORT ?? DEFAULT_SERVER_PORT);
await listen(server, port);
console.log(`Game server listening on ws://localhost:${port}`);
