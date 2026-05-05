import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/start-interview": "http://localhost:5000",
      "/next-question": "http://localhost:5000",
      "/evaluate-answer": "http://localhost:5000"
    }
  }
});
