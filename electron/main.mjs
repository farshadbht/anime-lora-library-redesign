import { app, BrowserWindow, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3210;
const URL = `http://127.0.0.1:${PORT}`;

app.setName("Anime LoRA Library Redesign");
app.setPath("userData", path.join(app.getPath("appData"), "AnimeLoRALibraryRedesign"));
process.env.ANIME_LORA_HOME = app.getPath("userData");
process.env.PORT = String(PORT);

// electron-builder unpacks esbuild outside app.asar. Set its explicit path
// before loading tsx, because tsx initializes esbuild during module loading.
if (app.isPackaged && process.platform === "win32") {
  const esbuildBinary = path.join(
    process.resourcesPath,
    "app.asar.unpacked",
    "node_modules",
    "@esbuild",
    "win32-x64",
    "esbuild.exe"
  );

  if (!fs.existsSync(esbuildBinary)) {
    throw new Error(`Packaged esbuild executable not found: ${esbuildBinary}`);
  }

  process.env.ESBUILD_BINARY_PATH = esbuildBinary;
}

// Load tsx only after ESBUILD_BINARY_PATH has been configured.
const { tsImport } = await import("tsx/esm/api");

// Run the Express application inside Electron's main process.
await tsImport(pathToFileURL(path.resolve(here, "../server.ts")).href, import.meta.url);

async function waitForServer() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(URL);
      if (response.ok || response.status < 500) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("The local Anime LoRA Library server did not start.");
}

async function createWindow() {
  await waitForServer();
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#17131f",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  window.once("ready-to-show", () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(URL)) shell.openExternal(url);
    return { action: "deny" };
  });
  await window.loadURL(URL);
}

app.whenReady().then(createWindow).catch((error) => {
  console.error(error);
  app.quit();
});

app.on("window-all-closed", () => app.quit());
