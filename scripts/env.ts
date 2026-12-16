import fs from "node:fs";

// Charge `.env` pour les scripts lancés hors de Next (tsx).
if (fs.existsSync(".env")) process.loadEnvFile(".env");
