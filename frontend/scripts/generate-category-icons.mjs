import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const outputDirectory = path.resolve(scriptDirectory, "../public/icons/categories");
const inputPath = process.argv[2];

if (!inputPath) {
  throw new Error("Usage: node scripts/generate-category-icons.mjs <icon-cards.html>");
}

const html = await readFile(inputPath, "utf8");
const imageMatches = [...html.matchAll(/<img\b[^>]*\bsrc=["']data:image\/[^;]+;base64,([^"']+)["'][^>]*>/gi)];
if (imageMatches.length !== 74) {
  throw new Error(`Expected 74 embedded category images, found ${imageMatches.length}.`);
}

const images = imageMatches.map((match) => Buffer.from(match[1], "base64"));
const cards = [
  "tham-my", "tho-dien-nuoc", "sua-dieu-hoa", "ve-sinh-nha", "giat-la", "rua-xe",
  "thue-xe", "hoc-them", "mam-non", "tieng-anh", "khu-vui-choi-tre-em", "sua-khoa",
  "pet-shop", "thu-y", "an-uong", "quan-an", "cafe", "nha-hang", "tra-sua", "fast-food",
  "bakery", "an-vat", "mua-sam", "sieu-thi", "tap-hoa", "thuc-pham-sach", "me-va-be",
  "thoi-trang", "dien-may-dien-thoai", "nha-sach", "hoa-qua-tang", "noi-that-gia-dung",
  "suc-khoe", "hieu-thuoc", "phong-kham", "nha-khoa", "mat-kinh", "vat-ly-tri-lieu",
  "xet-nghiem-tiem-chung", "lam-dep", "toc", "nail-mi", "spa-massage", "phun-xam",
  "thu-cung", "sua-chua-nha-cua", "sua-do-gia-dung", "tho-moc-noi-that", "diet-con-trung",
  "chuyen-nha", "giat-la-may-mac", "may-do-sua-quan-ao", "sua-giay-tui", "xe-co",
  "sua-xe-may", "gara-o-to", "giao-duc", "nang-khieu", "gia-su", "the-thao-giai-tri",
  "gym", "yoga-pilates", "be-boi", "san-the-thao", "karaoke", "bi-a", "dich-vu-khac",
  "ngan-hang-atm", "buu-dien-chuyen-phat", "in-an-photo", "chup-anh", "bat-dong-san",
  "du-lich-ve", "thu-y",
];

const imageForCard = (index) => images[index === 12 ? 44 : index];
// These 16 source cards have position badges that are not part of the icons.
const numberedCardIndexes = new Set(Array.from({ length: 16 }, (_, index) => index + 30));

async function saveIcon(slug, image, extract, removeNumberBadge = false) {
  let pipeline = sharp(image);
  if (extract) pipeline = pipeline.extract(extract);
  if (removeNumberBadge) {
    pipeline = pipeline.composite([
      {
        input: Buffer.from(
          '<svg width="36" height="36"><circle cx="20" cy="20" r="12" fill="#ffffff"/></svg>',
        ),
        left: 0,
        top: 0,
      },
    ]);
  }
  await pipeline
    .resize(256, 256, { fit: "contain", background: "#ffffff" })
    .webp({ quality: 84, effort: 5 })
    .toFile(path.join(outputDirectory, `${slug}.webp`));
}

await mkdir(outputDirectory, { recursive: true });

for (let index = 0; index < cards.length; index += 1) {
  const slug = cards[index];
  if (index === 13) {
    // Split the combined pet card; the dedicated veterinary card later replaces this half.
    const metadata = await sharp(images[index]).metadata();
    const halfWidth = Math.floor(metadata.width / 2);
    await saveIcon("thu-y", images[index], {
      left: 0,
      top: 0,
      width: halfWidth,
      height: metadata.height,
    });
    await saveIcon("spa-pet", images[index], {
      left: halfWidth,
      top: 0,
      width: metadata.width - halfWidth,
      height: metadata.height,
    });
    continue;
  }
  // The supplied Pet shop card is blank; reuse the matching pet illustration instead.
  await saveIcon(slug, imageForCard(index), undefined, index === 12 || numberedCardIndexes.has(index));
}
