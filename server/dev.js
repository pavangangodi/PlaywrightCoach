import "dotenv/config";
import { createApp } from "./app.js";

const port = process.env.DEV_PORT || 5173;
const app = createApp();

app.listen(port, () => {
  console.log(`Playwright Interview Coach running on http://localhost:${port}`);
});
