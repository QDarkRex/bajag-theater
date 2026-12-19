import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { env } from "@/common/utils/envConfig";
import { localRecorderUrl } from "@/common/utils/hlsManifest";
import { clearActiveStreamProcess, setActiveStreamProcess } from "@/common/utils/streamState";
import { app } from "@/server";

const cookiePath = path.resolve(env.COOKIES);
const backupPath = `${cookiePath}.cookie-refresh-test.bak`;

async function backupCookies() {
  await mkdir(path.dirname(cookiePath), { recursive: true });
  try {
    await copyFile(cookiePath, backupPath);
  } catch {
    await writeFile(backupPath, "");
  }
}

async function restoreCookies() {
  try {
    const backup = await readFile(backupPath, "utf8");
    await writeFile(cookiePath, backup);
  } catch {
    // The URL test never creates a backup.
  } finally {
    await rm(backupPath, { force: true });
  }
}

describe("seamless cookie refresh", () => {
  afterEach(async () => {
    await restoreCookies();
  });

  it("points the recorder at the local cookie-aware HLS proxy", () => {
    expect(localRecorderUrl("https://media.idn.app/live/gold-room/index.m3u8", 6969)).toBe(
      `http://127.0.0.1:6969/livestream/proxy/${Buffer.from("https://media.idn.app/live/gold-room/index.m3u8").toString("base64url")}.m3u8`,
    );
  });

  it("saving cookies does not stop an active recording", async () => {
    await backupCookies();
    const kill = vi.fn();
    const recorder = { killed: false, kill } as never;
    setActiveStreamProcess(recorder);

    try {
      const response = await request(app).post("/livestream/cookies").send({
        cookies: "id_token=fixture; CloudFront-Policy=fixture",
      });

      expect(response.status).toBe(200);
      expect(kill).not.toHaveBeenCalled();
    } finally {
      clearActiveStreamProcess(recorder);
    }
  });
});
