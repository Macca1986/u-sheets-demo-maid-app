import basicSsl from "@vitejs/plugin-basic-ssl";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [react(), ...(mode === "phone" ? [basicSsl()] : [])],
  server: {
    host: mode === "phone",
  },
}));
