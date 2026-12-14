import { DecodedStory } from "@/lib/types";

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let current = "";

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/[.,;:\s]*$/, "") + "…";
  }
  return lines;
}

/**
 * Generates a crisp 1080x1350 branded WhatsApp / Instagram Story PNG card
 * directly in the browser (100% client-side, ₹0 cost).
 */
export async function generateWhatsAppShareCard(
  story: DecodedStory
): Promise<{ dataUrl: string; blob: Blob }> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");

  // Clean White Editorial Canvas
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  // Top Crimson Brand Strip
  ctx.fillStyle = "#E21B22";
  ctx.fillRect(0, 0, W, 20);

  // Pointer Stack logo
  ctx.save();
  ctx.translate(66, 58);
  ctx.scale(0.94, 0.94);
  [
    ["#FF6B00", "M2 8H41L50 16L41 24H2Z"],
    ["#E11D74", "M2 30H57L66 38L57 46H2Z"],
    ["#6D28D9", "M2 52H73L82 60L73 68H2Z"],
    ["#00A6A6", "M2 74H89L98 82L89 90H2Z"],
  ].forEach(([color, path]) => {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  });
  ctx.restore();

  // Header Masthead Row
  ctx.fillStyle = "#E21B22";
  ctx.font = "800 24px 'Rethink Sans', system-ui, sans-serif";
  ctx.fillText("THE 4-POINTER PROMISE", 180, 86);

  ctx.fillStyle = "#141414";
  ctx.font = "800 44px 'Rethink Sans', system-ui, sans-serif";
  ctx.fillText("DAILY NEWS POINTERS", 180, 140);
  const nameWidth = ctx.measureText("DAILY NEWS POINTERS").width;
  ctx.fillStyle = "#E21B22";
  ctx.fillText(".", 180 + nameWidth, 140);

  // Category Pill on Top Right (level with the small line, clear of the name)
  const catText = story.category.toUpperCase();
  ctx.font = "800 22px 'Rethink Sans', system-ui, sans-serif";
  const catW = ctx.measureText(catText).width + 44;
  ctx.fillStyle = "#FDECEC";
  ctx.beginPath();
  ctx.roundRect(W - 68 - catW, 52, catW, 46, 23);
  ctx.fill();
  ctx.fillStyle = "#E21B22";
  ctx.fillText(catText, W - 68 - catW + 22, 83);

  // Divider
  ctx.fillStyle = "#141414";
  ctx.fillRect(68, 170, W - 136, 3);

  // Headline
  ctx.fillStyle = "#141414";
  ctx.font = "800 50px 'Rethink Sans', system-ui, sans-serif";
  const headLines = wrapLines(ctx, story.headline, W - 136, 4);
  let y = 248;
  for (const line of headLines) {
    ctx.fillText(line, 68, y);
    y += 62;
  }

  // 01 / THE SIGNAL Box
  y += 18;
  ctx.font = "600 30px 'Rethink Sans', system-ui, sans-serif";
  const sigLines = wrapLines(ctx, story.signal, W - 200, 4);
  const sigH = 68 + sigLines.length * 42 + 24;

  ctx.fillStyle = "#FAFAFA";
  ctx.beginPath();
  ctx.roundRect(68, y, W - 136, sigH, 20);
  ctx.fill();
  ctx.fillStyle = "#E21B22";
  ctx.fillRect(68, y, 10, sigH);

  ctx.font = "800 22px 'Rethink Sans', system-ui, sans-serif";
  ctx.fillText("01 / THE SIGNAL", 104, y + 44);
  ctx.fillStyle = "#1A1A1A";
  ctx.font = "600 30px 'Rethink Sans', system-ui, sans-serif";
  let sy = y + 90;
  for (const l of sigLines) {
    ctx.fillText(l, 104, sy);
    sy += 42;
  }

  // 02 / THE DECODE (Top 2 key points)
  y += sigH + 38;
  ctx.fillStyle = "#595959";
  ctx.font = "800 22px 'Rethink Sans', system-ui, sans-serif";
  ctx.fillText("02 / KEY POINTERS", 68, y);
  y += 44;

  const pts = story.decodePoints.slice(0, 2);
  for (let i = 0; i < pts.length; i++) {
    ctx.fillStyle = "#E21B22";
    ctx.font = "800 26px 'Rethink Sans', system-ui, sans-serif";
    ctx.fillText(`0${i + 1}`, 68, y);

    ctx.fillStyle = "#2E2E2E";
    ctx.font = "500 28px 'Rethink Sans', system-ui, sans-serif";
    const pLines = wrapLines(ctx, pts[i], W - 190, 3);
    for (const pl of pLines) {
      ctx.fillText(pl, 120, y);
      y += 38;
    }
    y += 18;
  }

  // 03 / INDIA LENS Footer Highlight (if space remains)
  if (y < H - 250) {
    ctx.fillStyle = "#F6F6F6";
    ctx.beginPath();
    ctx.roundRect(68, y, W - 136, 155, 18);
    ctx.fill();
    ctx.fillStyle = "#141414";
    ctx.font = "800 21px 'Rethink Sans', system-ui, sans-serif";
    ctx.fillText("03 / INDIA LENS", 96, y + 40);
    ctx.fillStyle = "#3D3D3D";
    ctx.font = "500 26px 'Rethink Sans', system-ui, sans-serif";
    const lensLines = wrapLines(ctx, story.whyItMatters, W - 192, 2);
    let ly = y + 84;
    for (const ll of lensLines) {
      ctx.fillText(ll, 96, ly);
      ly += 36;
    }
  }

  // Bottom Dark Footer Banner
  ctx.fillStyle = "#0B0F1A";
  ctx.fillRect(0, H - 146, W, 146);
  ctx.fillStyle = "#E21B22";
  ctx.fillRect(0, H - 146, W, 6);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 34px 'Rethink Sans', system-ui, sans-serif";
  ctx.fillText("dailynewspointers.in", 68, H - 72);

  ctx.fillStyle = "#FFD600";
  ctx.font = "700 26px 'Rethink Sans', system-ui, sans-serif";
  ctx.fillText("45-Second Explainers · Signal Over Noise", 68, H - 32);

  const dataUrl = canvas.toDataURL("image/png");
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Blob failed"))), "image/png")
  );
  return { dataUrl, blob };
}
