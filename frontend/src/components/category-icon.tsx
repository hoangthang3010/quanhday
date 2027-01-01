import Image from "next/image";

import { getCategoryIcon } from "@/lib/category-icons";

export function CategoryIcon({
  slug,
  className,
  size,
}: {
  slug: string;
  className?: string;
  size: number;
}) {
  return (
    <Image
      alt=""
      aria-hidden="true"
      className={className}
      height={size}
      src={getCategoryIcon(slug)}
      width={size}
    />
  );
}
