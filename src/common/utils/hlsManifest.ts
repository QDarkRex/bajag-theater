function getProxyExtension(targetUrl: string) {
  const pathname = new URL(targetUrl).pathname;
  const match = pathname.match(/\.[a-z0-9]+$/i);
  return match?.[0] ?? "";
}

function toProxyUrl(targetUrl: string) {
  const encodedUrl = Buffer.from(targetUrl).toString("base64url");
  // Keep rewritten HLS resources on the origin used by the player. An absolute
  // LAN URL works for local clients but breaks public HTTPS playback with an
  // unreachable mixed-content URL. Relative URLs work for both deployments.
  return `/livestream/proxy/${encodedUrl}${getProxyExtension(targetUrl)}`;
}

export function localRecorderUrl(playbackUrl: string, port: number) {
  // Streamlink keeps the cookies it was started with. Recording through the
  // local proxy lets a later cookie save take effect on the next playlist reload.
  return `http://127.0.0.1:${port}${toProxyUrl(playbackUrl)}`;
}

function resolveProxyUrl(uri: string, baseUrl: string) {
  if (uri.startsWith("data:")) {
    return uri;
  }

  return toProxyUrl(new URL(uri, baseUrl).toString());
}

export function rewriteManifest(manifest: string, baseUrl: string) {
  return manifest
    .split("\n")
    .map((line) => {
      const trimmedLine = line.trim();

      if (!trimmedLine) {
        return line;
      }

      if (trimmedLine.startsWith("#EXT-X-PREFETCH:")) {
        const [prefix, uri] = line.split(/:(.+)/);
        return `${prefix}:${resolveProxyUrl(uri, baseUrl)}`;
      }

      if (trimmedLine.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => `URI="${resolveProxyUrl(uri, baseUrl)}"`);
      }

      return resolveProxyUrl(trimmedLine, baseUrl);
    })
    .join("\n");
}

export function selectManifestVariant(manifest: string, targetHeight: number): string | null {
  const lines = manifest.split("\n");
  const output: string[] = [];
  let selected = false;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (!line.trim().startsWith("#EXT-X-STREAM-INF:")) {
      output.push(line);
      continue;
    }

    let uriIndex = index + 1;
    while (uriIndex < lines.length && (!lines[uriIndex].trim() || lines[uriIndex].trim().startsWith("#"))) {
      uriIndex++;
    }

    const height = Number(line.match(/RESOLUTION=\d+x(\d+)/i)?.[1]);
    if (height === targetHeight && uriIndex < lines.length) {
      output.push(...lines.slice(index, uriIndex + 1));
      selected = true;
    }

    index = Math.max(index, uriIndex);
  }

  return selected ? output.join("\n") : null;
}
