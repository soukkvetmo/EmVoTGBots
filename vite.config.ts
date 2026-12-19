import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default // Относительные пути: сборка работает и в корне домена, и в /имя-репозитория/.
defineConfig({ base: "./", plugins: [react(), tailwindcss()], build: { sourcemap: false } });
