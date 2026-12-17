"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Dices, LoaderCircle, RotateCw, Sparkles } from "lucide-react";

import { getBusinesses } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Business } from "@/lib/types";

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

const wheelColors = ["#fff1e8", "#ffedd5", "#fef3c7", "#ffe4e6", "#fce7f3", "#ede9fe", "#dbeafe", "#dcfce7"];

function getWheelBackground(wheelDishes: Dish[]) {
  const segmentAngle = 360 / wheelDishes.length;
  const stops = wheelDishes.map((_, index) => {
    const start = index * segmentAngle;
    const end = (index + 1) * segmentAngle;
    return `${wheelColors[index % wheelColors.length]} ${start}deg ${end}deg`;
  });
  return `conic-gradient(${stops.join(", ")})`;
}

async function loadMatchingBusinesses(dish: Dish, signal: AbortSignal) {
  const pageSize = 100;
  const filters = { area: "ocean-park", menu_q: dish.name, page_size: pageSize };
  const firstPage = await getBusinesses({ ...filters, page: 1 }, { signal });
  const remainingPages = await Promise.all(
    Array.from({ length: Math.ceil(firstPage.total / pageSize) - 1 }, (_, index) =>
      getBusinesses({ ...filters, page: index + 2 }, { signal }),
    ),
  );
  return [firstPage, ...remainingPages].flatMap((page) => page.items);
}

export function FoodRoulette() {
  const [rotation, setRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [result, setResult] = useState<Dish | null>(null);
  const [resultBusinesses, setResultBusinesses] = useState<Business[] | null>(null);
  const [businessesLoading, setBusinessesLoading] = useState(false);
  const [businessesError, setBusinessesError] = useState<string | null>(null);
  const [continuePromptDismissed, setContinuePromptDismissed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const resultTimerRef = useRef<number | null>(null);
  const businessesControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(mediaQuery.matches);
    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);
    return () => {
      mediaQuery.removeEventListener("change", updatePreference);
      if (resultTimerRef.current !== null) window.clearTimeout(resultTimerRef.current);
      businessesControllerRef.current?.abort();
    };
  }, []);

  const lookupBusinesses = (dish: Dish) => {
    businessesControllerRef.current?.abort();
    const controller = new AbortController();
    businessesControllerRef.current = controller;
    setBusinessesLoading(true);
    setBusinessesError(null);
    setResultBusinesses(null);
    void loadMatchingBusinesses(dish, controller.signal)
      .then((businesses) => {
        if (!controller.signal.aborted) setResultBusinesses(businesses);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setBusinessesError(
          error instanceof Error ? error.message : "Không tải được danh sách quán có món này.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusinessesLoading(false);
      });
  };

  const spin = () => {
    if (isSpinning) return;
    const winnerIndex = Math.floor(Math.random() * dishes.length);
    const selectedDish = dishes[winnerIndex];
    const segmentAngle = 360 / dishes.length;
    const segmentCenter = (winnerIndex + 0.5) * segmentAngle;
    const currentRotation = ((rotation % 360) + 360) % 360;
    const targetRotation = (360 - segmentCenter + 360) % 360;
    const extraRotation = (targetRotation - currentRotation + 360) % 360;
    const nextRotation = rotation + extraRotation + 6 * 360;

    setResult(null);
    setContinuePromptDismissed(false);
    setIsSpinning(true);
    setRotation(nextRotation);
    lookupBusinesses(selectedDish);
    if (reducedMotion) {
      setIsSpinning(false);
      setResult(selectedDish);
      return;
    }
    resultTimerRef.current = window.setTimeout(() => {
      setResult(selectedDish);
      setIsSpinning(false);
      resultTimerRef.current = null;
    }, 4600);
  };

  const spinAgainAfterNoResults = () => {
    if (!result) return;
    spin();
  };

  const retryBusinessLookup = () => {
    if (result) lookupBusinesses(result);
  };

  const segmentAngle = 360 / dishes.length;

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
          Danh sách món cố định. Quay xong sẽ tìm các quán có món đó quanh Ocean Park.
        </p>
      </div>

      <Card className="mt-8 overflow-hidden">
        <CardContent className="flex flex-col items-center p-5 sm:p-8">
          <div className="flex w-full flex-col items-center">
            <div className="relative mt-2 size-[min(76vw,22rem)]">
              <div
                aria-label={`Vòng quay gồm ${dishes.length} món`}
                className="absolute inset-0 rounded-full border-[10px] border-white shadow-xl ring-1 ring-border"
                role="img"
                style={{
                  background: getWheelBackground(dishes),
                  transform: `rotate(${rotation}deg)`,
                  transition: reducedMotion ? "none" : "transform 4.5s cubic-bezier(0.12, 0.76, 0.16, 1)",
                }}
              >
                {dishes.map((dish, index) => {
                  if (dishes.length > 12 && index % Math.ceil(dishes.length / 16) !== 0) {
                    return null;
                  }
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
                      {dishes.length <= 12 ? `${dish.emoji} ${dish.wheelLabel}` : dish.emoji}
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
              {dishes.length} món trong danh sách cố định
            </p>
            <Button
              className="mt-4 min-w-48"
              disabled={isSpinning || businessesLoading}
              onClick={spin}
              size="lg"
              type="button"
            >
              {isSpinning ? (
                <><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Đang quay...</>
              ) : businessesLoading ? (
                <><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Đang tìm quán...</>
              ) : (
                <><RotateCw aria-hidden="true" className="size-4" /> Quay thôi!</>
              )}
            </Button>

            <div className="mt-5 w-full">
              <h2 className="mb-2 text-sm font-semibold">Danh sách món trong vòng quay</h2>
              <ul className="flex flex-wrap gap-2">
                {dishes.map((dish) => (
                  <li
                    className="rounded-full border border-border bg-secondary/60 px-3 py-1 text-xs"
                    key={dish.name}
                  >
                    {dish.emoji} {dish.name}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {result && (
            <div aria-live="polite" className="mt-7 w-full rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-6">
              <div className="text-center">
                <p className="text-sm font-semibold text-primary">Hôm nay ăn món này nhé:</p>
                <h2 className="mt-2 text-2xl font-extrabold">
                  {result.emoji} {result.name}
                </h2>
              </div>
              {businessesLoading ? (
                <p className="mt-4 flex justify-center gap-2 text-sm text-muted-foreground" role="status">
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  Đang tải danh sách quán...
                </p>
              ) : businessesError ? (
                <div className="mt-4 text-center">
                  <p className="text-sm text-destructive" role="alert">
                    Không tải được danh sách quán: {businessesError}
                  </p>
                  <Button className="mt-3" onClick={retryBusinessLookup} type="button" variant="outline">
                    Thử tải lại
                  </Button>
                </div>
              ) : resultBusinesses?.length ? (
                <>
                  <p className="mt-4 text-sm font-semibold">
                    Tìm thấy {resultBusinesses.length} quán có món này:
                  </p>
                  <ul className="mt-2 grid max-h-[28rem] gap-2 overflow-y-auto sm:grid-cols-2">
                    {resultBusinesses.map((business) => (
                      <li key={business.id}>
                        <Link
                          className="block h-full rounded-xl border border-border bg-background p-3 transition-colors hover:border-primary/40 hover:bg-primary/5"
                          href={`/businesses/${business.slug}`}
                        >
                          <span className="block font-semibold">{business.name}</span>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {business.address || business.sub_area || "Ocean Park"}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Button asChild>
                      <Link href={`/search?menu_q=${encodeURIComponent(result.name)}&area=ocean-park`}>
                        Xem các quán có món này <ArrowRight aria-hidden="true" className="size-4" />
                      </Link>
                    </Button>
                    <Button onClick={() => spin()} type="button" variant="outline">
                      <Dices aria-hidden="true" className="size-4" /> Quay lại
                    </Button>
                  </div>
                </>
              ) : (
                <div className="mt-4 rounded-xl border border-border bg-background p-4 text-center">
                  {continuePromptDismissed ? (
                    <p className="text-sm text-muted-foreground">
                      Chưa tìm thấy quán cho món này. Bạn có thể quay lại khi muốn.
                    </p>
                  ) : (
                    <>
                      <p className="text-sm">
                        Không tìm thấy quán nào có món này. Bạn có muốn quay tiếp không?
                      </p>
                      <div className="mt-3 flex flex-wrap justify-center gap-2">
                        <Button onClick={spinAgainAfterNoResults} type="button">
                          Có, quay tiếp
                        </Button>
                        <Button
                          onClick={() => setContinuePromptDismissed(true)}
                          type="button"
                          variant="outline"
                        >
                          Không, để sau
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
