import net from "node:net";

export async function isDatabaseReady() {
  const url = process.env.DATABASE_URL;
  if (!url) return false;
  if (url.startsWith("file:")) return true;

  try {
    const parsed = new URL(url);
    const host = parsed.hostname || "localhost";
    const port = Number(parsed.port || 5432);

    return await new Promise<boolean>((resolve) => {
      const socket = net.createConnection({ host, port });
      const done = (ready: boolean) => {
        socket.removeAllListeners();
        socket.destroy();
        resolve(ready);
      };
      socket.setTimeout(500);
      socket.once("connect", () => done(true));
      socket.once("timeout", () => done(false));
      socket.once("error", () => done(false));
    });
  } catch {
    return false;
  }
}

export const databaseSetupMessage =
  "Database is not ready. Run prisma:migrate and prisma:seed, then refresh Wint Mart.";
