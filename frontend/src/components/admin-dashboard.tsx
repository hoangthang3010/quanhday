"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth-provider";
import { AdminSuggestions } from "@/components/admin-suggestions";
import { LocationEditor } from "@/components/location-editor";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { Area, Category, ManagedBusiness, ManagedBusinessPage } from "@/lib/types";

type AdminUser = {
  id: string;
  email: string;
  role: "owner" | "admin";
  is_active: boolean;
  created_at: string;
};

type AdminCategory = Category & { is_active: boolean };
type OcrVocabularyTerm = { id: string; term: string };
type Tab = "businesses" | "suggestions" | "users" | "taxonomy" | "ocr-vocabulary";
type BusinessFilter = "missing" | "pending" | "all";

export function AdminDashboard() {
  const router = useRouter();
  const { user, isLoading, api } = useAuth();
  const [tab, setTab] = useState<Tab>("businesses");
  const [filter, setFilter] = useState<BusinessFilter>("missing");
  const [businesses, setBusinesses] = useState<ManagedBusiness[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const locationEditorRef = useRef<HTMLDivElement>(null);
  const [total, setTotal] = useState(0);
  const [location, setLocation] = useState<{ lat: number | null; lng: number | null }>({
    lat: null,
    lng: null,
  });
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingLocation, setSavingLocation] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [areaName, setAreaName] = useState("");
  const [areaSlug, setAreaSlug] = useState("");
  const [ocrTerms, setOcrTerms] = useState<OcrVocabularyTerm[]>([]);
  const [newOcrTerms, setNewOcrTerms] = useState("");
  const [savingOcrTerms, setSavingOcrTerms] = useState(false);

  const loadBusinesses = useCallback(async () => {
    const params = new URLSearchParams();
    if (filter === "missing") params.set("has_location", "false");
    if (filter === "pending") params.set("status", "pending");
    const response = await api<ManagedBusinessPage>(`/admin/businesses?${params.toString()}`);
    setBusinesses(response.items);
    setTotal(response.total);
    const activeId = selectedIdRef.current;
    const nextSelection =
      response.items.find((business) => business.id === activeId) ?? response.items[0] ?? null;
    selectedIdRef.current = nextSelection?.id ?? null;
    setSelectedId(nextSelection?.id ?? null);
    setLocation({ lat: nextSelection?.lat ?? null, lng: nextSelection?.lng ?? null });
  }, [api, filter]);

  const loadTaxonomy = useCallback(async () => {
    const [categoryRows, areaRows] = await Promise.all([
      api<AdminCategory[]>("/admin/categories"),
      api<Area[]>("/admin/areas"),
    ]);
    setCategories(categoryRows);
    setAreas(areaRows);
  }, [api]);

  const loadUsers = useCallback(async () => {
    const query = new URLSearchParams();
    if (userSearch.trim()) query.set("q", userSearch.trim());
    setUsers(await api<AdminUser[]>(`/admin/users?${query.toString()}`));
  }, [api, userSearch]);

  const loadOcrVocabulary = useCallback(async () => {
    setOcrTerms(await api<OcrVocabularyTerm[]>("/admin/ocr-vocabulary"));
  }, [api]);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/admin/login");
      return;
    }
    if (user.role !== "admin") {
      router.replace("/dashboard");
      return;
    }
    Promise.resolve()
      .then(() =>
        Promise.all([loadBusinesses(), loadTaxonomy(), loadUsers(), loadOcrVocabulary()]),
      )
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : "Không tải được dữ liệu quản trị."),
      )
      .finally(() => setLoading(false));
  }, [isLoading, loadBusinesses, loadOcrVocabulary, loadTaxonomy, loadUsers, router, user]);

  const selected = businesses.find((business) => business.id === selectedId) ?? null;

  const chooseBusiness = (business: ManagedBusiness) => {
    selectedIdRef.current = business.id;
    setSelectedId(business.id);
    setLocation({ lat: business.lat, lng: business.lng });
    if (window.matchMedia("(max-width: 1023px)").matches) {
      window.requestAnimationFrame(() =>
        locationEditorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    }
  };

  const saveLocation = async () => {
    if (!selected) return;
    setSavingLocation(true);
    try {
      const response = await api<{ business: ManagedBusiness; warnings: string[] }>(
        `/admin/businesses/${selected.id}/location`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(location),
        },
      );
      if (response.warnings.length) response.warnings.forEach((warning) => toast.warning(warning));
      else toast.success("Đã cập nhật tọa độ.");
      await loadBusinesses();
      setSelectedId(selected.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể cập nhật tọa độ.");
    } finally {
      setSavingLocation(false);
    }
  };

  const updateStatus = async (business: ManagedBusiness, status: ManagedBusiness["status"]) => {
    try {
      await api(`/admin/businesses/${business.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      toast.success(
        status === "approved"
          ? business.status === "hidden"
            ? "Đã hiển thị lại cơ sở."
            : "Đã duyệt cơ sở."
          : "Đã ẩn cơ sở.",
      );
      await loadBusinesses();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể cập nhật trạng thái.");
    }
  };

  const deleteBusiness = async (business: ManagedBusiness) => {
    if (
      !window.confirm(
        `Xóa “${business.name}”? Cơ sở sẽ bị ẩn khỏi website và không thể khôi phục từ trang quản trị.`,
      )
    ) {
      return;
    }

    setDeletingId(business.id);
    try {
      await api(`/admin/businesses/${business.id}`, { method: "DELETE" });
      toast.success("Đã xóa cơ sở.");
      await loadBusinesses();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể xóa cơ sở.");
    } finally {
      setDeletingId(null);
    }
  };

  const updateUser = async (target: AdminUser, changes: Partial<Pick<AdminUser, "role" | "is_active">>) => {
    try {
      const updated = await api<AdminUser>(`/admin/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      setUsers((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      toast.success("Đã cập nhật tài khoản.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể cập nhật tài khoản.");
    }
  };

  const createCategory = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await api("/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: categorySlug, name: categoryName, coming_soon: true }),
      });
      setCategorySlug("");
      setCategoryName("");
      await loadTaxonomy();
      toast.success("Đã tạo danh mục.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể tạo danh mục.");
    }
  };

  const createArea = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await api("/admin/areas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: areaSlug, name: areaName }),
      });
      setAreaSlug("");
      setAreaName("");
      await loadTaxonomy();
      toast.success("Đã tạo khu vực.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể tạo khu vực.");
    }
  };

  const editArea = async (area: Area) => {
    const name = window.prompt("Tên khu vực mới:", area.name)?.trim();
    if (!name || name === area.name) return;
    try {
      await api(`/admin/areas/${area.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      await loadTaxonomy();
      toast.success("Đã cập nhật khu vực.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể cập nhật khu vực.");
    }
  };

  const toggleCategory = async (category: AdminCategory) => {
    try {
      await api(`/admin/categories/${category.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !category.is_active }),
      });
      await loadTaxonomy();
      toast.success(category.is_active ? "Đã khóa danh mục." : "Đã mở danh mục.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể cập nhật danh mục.");
    }
  };

  const addOcrVocabulary = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const terms = newOcrTerms
      .split(/[\n,;]+/)
      .map((term) => term.trim())
      .filter(Boolean);
    if (!terms.length) return;
    setSavingOcrTerms(true);
    try {
      const updated = await api<OcrVocabularyTerm[]>("/admin/ocr-vocabulary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ terms }),
      });
      setOcrTerms(updated);
      setNewOcrTerms("");
      toast.success(`Đã lưu từ điển OCR (${terms.length} cụm từ gửi lên).`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể lưu từ điển OCR.");
    } finally {
      setSavingOcrTerms(false);
    }
  };

  const deleteOcrTerm = async (item: OcrVocabularyTerm) => {
    try {
      await api(`/admin/ocr-vocabulary/${item.id}`, { method: "DELETE" });
      setOcrTerms((current) => current.filter((term) => term.id !== item.id));
      toast.success(`Đã xóa “${item.term}” khỏi từ điển OCR.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể xóa cụm từ.");
    }
  };

  if (isLoading || loading) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-7xl space-y-4 px-4 py-10">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96 w-full" />
        </main>
      </>
    );
  }
  if (!user || user.role !== "admin") return <SiteHeader />;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Badge>ADMIN</Badge>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight">Bảng điều khiển</h1>
            <p className="mt-1 text-sm text-muted-foreground">{user.email}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/dashboard">Thêm / sửa dịch vụ</Link>
            </Button>
            {([
              ["businesses", "Cơ sở"],
              ["suggestions", "Đề xuất"],
              ["users", "Người dùng"],
              ["taxonomy", "Danh mục & khu vực"],
              ["ocr-vocabulary", "Từ điển OCR"],
            ] as const).map(([key, label]) => (
              <Button key={key} onClick={() => setTab(key)} variant={tab === key ? "default" : "outline"}>
                {label}
              </Button>
            ))}
          </div>
        </div>

        {tab === "suggestions" && <AdminSuggestions />}

        {tab === "businesses" && (
          <section className="mt-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">Duyệt cơ sở và bổ sung tọa độ</h2>
                <p className="text-sm text-muted-foreground">{total} cơ sở trong bộ lọc</p>
              </div>
              <Select
                aria-label="Lọc cơ sở"
                className="h-11 w-auto min-w-44"
                containerClassName="w-auto"
                clearable={false}
                onValueChange={(value) => setFilter(value as BusinessFilter)}
                options={[
                  { value: "missing", label: "Chưa có tọa độ" },
                  { value: "pending", label: "Chờ duyệt" },
                  { value: "all", label: "Tất cả" },
                ]}
                value={filter}
              />
            </div>
            <div className="grid gap-5 lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
              <div className="max-h-[720px] space-y-2 overflow-y-auto pr-1">
                {businesses.map((business) => (
                  <Card
                    className={
                      selectedId === business.id
                        ? "border-primary bg-primary/5 shadow-md ring-1 ring-primary/20"
                        : ""
                    }
                    key={business.id}
                  >
                    <CardContent className="p-4">
                      <Button
                        aria-pressed={selectedId === business.id}
                        className="h-auto w-full justify-start whitespace-normal p-3 text-left"
                        onClick={() => chooseBusiness(business)}
                        type="button"
                        variant="ghost"
                      >
                        <span className="block font-semibold">{business.name}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {business.category_name} · {business.area_name}
                        </span>
                        <span className="mt-2 flex flex-wrap gap-2">
                          <Badge>{business.status === "approved" ? "Đã duyệt" : business.status === "hidden" ? "Đang ẩn" : "Chờ duyệt"}</Badge>
                          {!business.has_location && <Badge className="bg-amber-100 text-amber-900">Chưa có tọa độ</Badge>}
                        </span>
                        <span className="mt-2 block text-xs font-medium text-primary">
                          Chọn quán để ghim vị trí hoặc tìm địa chỉ
                        </span>
                      </Button>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {business.status !== "approved" && (
                          <Button
                            onClick={() => void updateStatus(business, "approved")}
                            size="sm"
                          >
                            {business.status === "hidden" ? "Hiện lại" : "Duyệt"}
                          </Button>
                        )}
                        {business.status !== "hidden" && (
                          <Button
                            onClick={() => void updateStatus(business, "hidden")}
                            size="sm"
                            variant="outline"
                          >
                            Ẩn
                          </Button>
                        )}
                        <Button
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          disabled={deletingId === business.id}
                          onClick={() => void deleteBusiness(business)}
                          size="sm"
                          variant="ghost"
                        >
                          <Trash2 className="size-4" />
                          {deletingId === business.id ? "Đang xóa..." : "Xóa"}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                {businesses.length === 0 && (
                  <Card><CardContent className="text-sm text-muted-foreground">Không có cơ sở phù hợp bộ lọc.</CardContent></Card>
                )}
              </div>
              {selected ? (
                <Card ref={locationEditorRef}>
                  <CardContent className="space-y-5 p-5">
                    <div>
                      <h3 className="text-lg font-bold">{selected.name}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">{selected.address ?? "Chưa có địa chỉ"}</p>
                    </div>
                    <LocationEditor
                      key={selected.id}
                      address={selected.address}
                      lat={location.lat}
                      lng={location.lng}
                      onAddressChange={() => undefined}
                      onChange={(lat, lng) => setLocation({ lat, lng })}
                    />
                    <div className="flex flex-wrap gap-3">
                      <Button disabled={savingLocation} onClick={() => void saveLocation()}>
                        {savingLocation ? "Đang lưu..." : "Lưu tọa độ"}
                      </Button>
                      {selected.status !== "approved" && (
                        <Button onClick={() => void updateStatus(selected, "approved")} variant="outline">
                          {selected.status === "hidden" ? "Hiện lại cơ sở" : "Duyệt cơ sở"}
                        </Button>
                      )}
                      {selected.status !== "hidden" && (
                        <Button onClick={() => void updateStatus(selected, "hidden")} variant="outline">
                          Ẩn cơ sở
                        </Button>
                      )}
                      <Button
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        disabled={deletingId === selected.id}
                        onClick={() => void deleteBusiness(selected)}
                        variant="ghost"
                      >
                        <Trash2 className="size-4" />
                        {deletingId === selected.id ? "Đang xóa..." : "Xóa cơ sở"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card><CardContent className="text-sm text-muted-foreground">Chọn một cơ sở để xem bản đồ và cập nhật vị trí.</CardContent></Card>
              )}
            </div>
          </section>
        )}

        {tab === "users" && (
          <section className="mt-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">Quản lý người dùng</h2>
                <p className="text-sm text-muted-foreground">Tối đa 200 tài khoản trong mỗi lượt tải.</p>
              </div>
              <Input
                className="max-w-sm"
                onChange={(event) => setUserSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void loadUsers();
                }}
                placeholder="Tìm email..."
                value={userSearch}
              />
              <Button onClick={() => void loadUsers()} variant="outline">Tìm</Button>
            </div>
            <div className="mt-4 space-y-2">
              {users.map((target) => (
                <Card key={target.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-medium">{target.email}</p>
                      <p className="text-xs text-muted-foreground">
                        {target.role === "admin" ? "Admin" : "Owner"} · {target.is_active ? "Đang hoạt động" : "Đã khóa"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Select
                        aria-label={`Vai trò ${target.email}`}
                        className="h-10 w-auto min-w-28 px-3"
                        containerClassName="w-auto"
                        clearable={false}
                        onValueChange={(value) => void updateUser(target, { role: value as AdminUser["role"] })}
                        options={[
                          { value: "owner", label: "Owner" },
                          { value: "admin", label: "Admin" },
                        ]}
                        value={target.role}
                      />
                      <Button
                        onClick={() => void updateUser(target, { is_active: !target.is_active })}
                        size="sm"
                        variant="outline"
                      >
                        {target.is_active ? "Khóa" : "Mở khóa"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {tab === "taxonomy" && (
          <section className="mt-7 grid gap-6 lg:grid-cols-2">
            <Card>
              <CardContent className="p-5">
                <h2 className="text-xl font-bold">Danh mục</h2>
                <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={createCategory}>
                  <Input onChange={(event) => setCategoryName(event.target.value)} placeholder="Tên danh mục" required value={categoryName} />
                  <Input onChange={(event) => setCategorySlug(event.target.value)} placeholder="slug-viet-thuong" required value={categorySlug} />
                  <Button type="submit">Thêm</Button>
                </form>
                <ul className="mt-4 divide-y divide-border">
                  {categories.map((category) => (
                    <li className="flex items-center justify-between gap-3 py-3" key={category.id}>
                      <span>
                        <span className="block font-medium">{category.name}</span>
                        <span className="text-xs text-muted-foreground">{category.slug} · {category.is_active ? "Đang mở" : "Đã khóa"}</span>
                      </span>
                      <Button onClick={() => void toggleCategory(category)} size="sm" variant="outline">
                        {category.is_active ? "Khóa" : "Mở"}
                      </Button>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <h2 className="text-xl font-bold">Khu vực</h2>
                <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={createArea}>
                  <Input onChange={(event) => setAreaName(event.target.value)} placeholder="Tên khu vực" required value={areaName} />
                  <Input onChange={(event) => setAreaSlug(event.target.value)} placeholder="slug-viet-thuong" required value={areaSlug} />
                  <Button type="submit">Thêm</Button>
                </form>
                <ul className="mt-4 divide-y divide-border">
                  {areas.map((area) => (
                    <li className="flex items-center justify-between gap-3 py-3" key={area.id}>
                      <span>
                        <span className="block font-medium">{area.name}</span>
                        <span className="text-xs text-muted-foreground">{area.slug}</span>
                      </span>
                      <Button onClick={() => void editArea(area)} size="sm" variant="outline">Đổi tên</Button>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </section>
        )}

        {tab === "ocr-vocabulary" && (
          <section className="mt-7 grid gap-6 lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
            <Card>
              <CardContent className="space-y-4 p-5">
                <div>
                  <h2 className="text-xl font-bold">Thêm cụm từ nhận diện</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Nhập mỗi món ăn, dịch vụ hoặc tên gọi trên một dòng. OCR sẽ dùng danh sách này
                    để hiệu chỉnh các kết quả gần giống.
                  </p>
                </div>
                <form className="space-y-3" onSubmit={addOcrVocabulary}>
                  <textarea
                    aria-label="Các cụm từ OCR mới"
                    className="min-h-48 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-4 focus-visible:ring-primary/10"
                    maxLength={60000}
                    onChange={(event) => setNewOcrTerms(event.target.value)}
                    placeholder={"bún cá chấm\ncơm bình dân\ngội đầu dưỡng sinh"}
                    value={newOcrTerms}
                  />
                  <Button disabled={savingOcrTerms} type="submit">
                    {savingOcrTerms ? "Đang lưu..." : "Thêm cụm từ"}
                  </Button>
                </form>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold">Ngân hàng tên món & dịch vụ</h2>
                    <p className="text-sm text-muted-foreground">
                      {ocrTerms.length} cụm từ đang được dùng cho OCR
                    </p>
                  </div>
                  <Button onClick={() => void loadOcrVocabulary()} variant="outline">
                    Làm mới
                  </Button>
                </div>
                <ul className="mt-4 grid max-h-[560px] gap-2 overflow-y-auto sm:grid-cols-2">
                  {ocrTerms.map((item) => (
                    <li
                      className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-sm"
                      key={item.id}
                    >
                      <span className="min-w-0 break-words">{item.term}</span>
                      <Button
                        aria-label={`Xóa ${item.term}`}
                        className="shrink-0"
                        onClick={() => void deleteOcrTerm(item)}
                        size="sm"
                        variant="ghost"
                      >
                        Xóa
                      </Button>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </section>
        )}
      </main>
    </>
  );
}
