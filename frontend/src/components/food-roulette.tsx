"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Dices, LoaderCircle, RotateCw, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Dish = { name: string; wheelLabel: string; emoji: string };

const dishes: Dish[] = [
  { name: "Phở bò", wheelLabel: "Phở bò", emoji: "🍜" },
  { name: "Phở gà", wheelLabel: "Phở gà", emoji: "🍜" },
  { name: "Phở cuốn", wheelLabel: "Phở cuốn", emoji: "🥢" },
  { name: "Bún riêu", wheelLabel: "Bún riêu", emoji: "🍲" },
  { name: "Bún đậu mắm tôm", wheelLabel: "Bún đậu", emoji: "🍲" },
  { name: "Bún cá", wheelLabel: "Bún cá", emoji: "🐟" },
  { name: "Bún chả", wheelLabel: "Bún chả", emoji: "🍢" },
  { name: "Bún bò Huế", wheelLabel: "Bún bò", emoji: "🍲" },
  { name: "Bún mọc", wheelLabel: "Bún mọc", emoji: "🍲" },
  { name: "Bún thịt nướng", wheelLabel: "Bún nướng", emoji: "🍢" },
  { name: "Mì ếch", wheelLabel: "Mì ếch", emoji: "🍜" },
  { name: "Mì chua cay", wheelLabel: "Mì cay", emoji: "🌶️" },
  { name: "Mì gà tần", wheelLabel: "Mì gà tần", emoji: "🍜" },
  { name: "Mì xào", wheelLabel: "Mì xào", emoji: "🍝" },
  { name: "Mì vằn thắn", wheelLabel: "Vằn thắn", emoji: "🍜" },
  { name: "Miến gà", wheelLabel: "Miến gà", emoji: "🍜" },
  { name: "Hủ tiếu", wheelLabel: "Hủ tiếu", emoji: "🍜" },
  { name: "Cơm rang", wheelLabel: "Cơm rang", emoji: "🍚" },
  { name: "Cơm gà", wheelLabel: "Cơm gà", emoji: "🍗" },
  { name: "Cơm tấm", wheelLabel: "Cơm tấm", emoji: "🍚" },
  { name: "Cơm sườn", wheelLabel: "Cơm sườn", emoji: "🍖" },
  { name: "Cơm niêu", wheelLabel: "Cơm niêu", emoji: "🍚" },
  { name: "Cơm văn phòng", wheelLabel: "Cơm VP", emoji: "🍱" },
  { name: "Lẩu gà", wheelLabel: "Lẩu gà", emoji: "🥘" },
  { name: "Lẩu Thái", wheelLabel: "Lẩu Thái", emoji: "🥘" },
  { name: "Lẩu riêu cua", wheelLabel: "Lẩu riêu", emoji: "🥘" },
  { name: "Đồ nướng", wheelLabel: "Đồ nướng", emoji: "🍢" },
  { name: "Gà rán", wheelLabel: "Gà rán", emoji: "🍗" },
  { name: "Bánh mì", wheelLabel: "Bánh mì", emoji: "🥖" },
  { name: "Bánh cuốn", wheelLabel: "Bánh cuốn", emoji: "🥟" },
  { name: "Bánh xèo", wheelLabel: "Bánh xèo", emoji: "🥞" },
  { name: "Bánh đa cua", wheelLabel: "Bánh đa", emoji: "🍜" },
  { name: "Bánh canh", wheelLabel: "Bánh canh", emoji: "🍲" },
  { name: "Xôi", wheelLabel: "Xôi", emoji: "🍚" },
  { name: "Cháo", wheelLabel: "Cháo", emoji: "🥣" },
  { name: "Nem nướng", wheelLabel: "Nem nướng", emoji: "🍢" },
  { name: "Ốc", wheelLabel: "Ốc", emoji: "🐚" },
  { name: "Đồ ăn vặt", wheelLabel: "Ăn vặt", emoji: "🍡" },
  { name: "Pizza", wheelLabel: "Pizza", emoji: "🍕" },
  { name: "Sushi", wheelLabel: "Sushi", emoji: "🍣" },
  { name: "Mì Ý", wheelLabel: "Mì Ý", emoji: "🍝" },
  { name: "Salad", wheelLabel: "Salad", emoji: "🥗" },
  { name: "Chè", wheelLabel: "Chè", emoji: "🍧" },
];

const wheelSegmentCount = 8;
const wheelColors = ["#fff1e8", "#ffedd5", "#fef3c7", "#ffe4e6", "#fce7f3", "#ede9fe", "#dbeafe", "#dcfce7"];
const segmentAngle = 360 / wheelSegmentCount;

function getWheelBackground() {
  const stops = Array.from({ length: wheelSegmentCount }, (_, index) => {
    const start = index * segmentAngle;
    const end = (index + 1) * segmentAngle;
    return `${wheelColors[index % wheelColors.length]} ${start}deg ${end}deg`;
  });
  return `conic-gradient(${stops.join(", ")})`;
}

function getRoundDishes() {
  const candidates = [...dishes];
  for (let index = 0; index < wheelSegmentCount; index += 1) {
    const swapIndex = index + Math.floor(Math.random() * (candidates.length - index));
    [candidates[index], candidates[swapIndex]] = [candidates[swapIndex], candidates[index]];
  }
  return candidates.slice(0, wheelSegmentCount);
}

export function FoodRoulette() {
  const [rotation, setRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [wheelDishes, setWheelDishes] = useState(() => dishes.slice(0, wheelSegmentCount));
  const [result, setResult] = useState<Dish | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const resultTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(mediaQuery.matches);
    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);
    return () => {
      mediaQuery.removeEventListener("change", updatePreference);
      if (resultTimerRef.current !== null) window.clearTimeout(resultTimerRef.current);
    };
  }, []);

  const spin = () => {
    if (isSpinning) return;
    const roundDishes = getRoundDishes();
    const winnerIndex = Math.floor(Math.random() * roundDishes.length);
    const segmentCenter = (winnerIndex + 0.5) * segmentAngle;
    const currentRotation = ((rotation % 360) + 360) % 360;
    const targetRotation = (360 - segmentCenter + 360) % 360;
    const extraRotation = (targetRotation - currentRotation + 360) % 360;
    const nextRotation = rotation + extraRotation + 6 * 360;

    setWheelDishes(roundDishes);
    setResult(null);
    setIsSpinning(true);
    setRotation(nextRotation);
    if (reducedMotion) {
      setIsSpinning(false);
      setResult(roundDishes[winnerIndex]);
      return;
    }
    resultTimerRef.current = window.setTimeout(() => {
      setResult(roundDishes[winnerIndex]);
      setIsSpinning(false);
      resultTimerRef.current = null;
    }, 4600);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="text-center">
        <Badge className="gap-1.5 bg-primary/10 text-primary">
          <Sparkles aria-hidden="true" className="size-3.5" />
          MINI GAME · VÒNG QUAY CHỌN MÓN
        </Badge>
        <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">
          Không biết ăn gì thì để tôi
        </h1>
        <p className="mt-3 text-base text-muted-foreground sm:text-lg">
          Quay xong than thở gì cũng tới tay tôi.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Từ phở bò, bún riêu đến mì ếch, cơm rang — để vòng quay quyết định món hôm nay.
        </p>
      </div>

      <Card className="mt-8 overflow-hidden">
        <CardContent className="flex flex-col items-center p-5 sm:p-8">
          <div className="relative mt-2 size-[min(76vw,22rem)]">
            <div
              aria-label="Vòng quay chọn loại món ăn"
              className="absolute inset-0 rounded-full border-[10px] border-white shadow-xl ring-1 ring-border"
              role="img"
              style={{
                background: getWheelBackground(),
                transform: `rotate(${rotation}deg)`,
                transition: reducedMotion ? "none" : "transform 4.5s cubic-bezier(0.12, 0.76, 0.16, 1)",
              }}
            >
              {wheelDishes.map((dish, index) => {
                const angle = (index + 0.5) * segmentAngle;
                const radians = (angle * Math.PI) / 180;
                const offsetX = Math.sin(radians) * 29;
                const offsetY = -Math.cos(radians) * 29;
                return (
                  <span
                    aria-hidden="true"
                    className="absolute max-w-[28%] -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[9px] font-extrabold text-foreground sm:text-[11px]"
                    key={dish.name}
                    style={{
                      left: `calc(50% + ${offsetX}%)`,
                      top: `calc(50% + ${offsetY}%)`,
                    }}
                  >
                    {dish.emoji} {dish.wheelLabel}
                  </span>
                );
              })}
            </div>
            <span
              aria-hidden="true"
              className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 border-x-[14px] border-t-[24px] border-x-transparent border-t-primary drop-shadow"
            />
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 z-10 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-white bg-primary text-primary-foreground shadow-lg"
            >
              <Dices className="size-6" />
            </span>
          </div>

          <p className="mt-5 text-sm text-muted-foreground">
            {dishes.length} món trong danh sách · mỗi lượt quay chọn ngẫu nhiên 8 món
          </p>
          <Button className="mt-4 min-w-48" disabled={isSpinning} onClick={spin} type="button" size="lg">
            {isSpinning ? (
              <><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Đang quay...</>
            ) : (
              <><RotateCw aria-hidden="true" className="size-4" /> Quay thôi!</>
            )}
          </Button>

          {result && (
            <div aria-live="polite" className="mt-7 w-full rounded-2xl border border-primary/20 bg-primary/5 p-5 text-center sm:p-6">
              <p className="text-sm font-semibold text-primary">Hôm nay ăn món này nhé:</p>
              <h2 className="mt-2 text-2xl font-extrabold">
                {result.emoji} {result.name}
              </h2>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button asChild>
                  <Link href={`/search?q=${encodeURIComponent(result.name)}&area=ocean-park`}>
                    Xem các quán có món này <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </Button>
                <Button onClick={spin} type="button" variant="outline">
                  <Dices aria-hidden="true" className="size-4" /> Quay lại
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
