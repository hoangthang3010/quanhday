import uuid
from datetime import datetime, time
from typing import Optional

from geoalchemy2 import Geography
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Computed,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    SmallInteger,
    String,
    Table,
    Text,
    Time,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(320), nullable=False, unique=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, server_default="owner")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))

    __table_args__ = (
        CheckConstraint("role IN ('owner', 'admin')", name="ck_users_role"),
    )


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    jti: Mapped[str] = mapped_column(String(36), nullable=False, unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    user: Mapped[User] = relationship()

    __table_args__ = (Index("ix_refresh_tokens_user_id", "user_id"),)


class Category(TimestampMixin, Base):
    __tablename__ = "categories"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    parent_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid, ForeignKey("categories.id", ondelete="SET NULL")
    )
    slug: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    coming_soon: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")

    parent: Mapped[Optional["Category"]] = relationship(remote_side=lambda: [Category.id])

    __table_args__ = (Index("ix_categories_parent_id", "parent_id"),)


business_category_links = Table(
    "business_category_links",
    Base.metadata,
    Column(
        "business_id",
        Uuid,
        ForeignKey("businesses.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "category_id",
        Uuid,
        ForeignKey("categories.id", ondelete="RESTRICT"),
        primary_key=True,
    ),
    Index("ix_business_category_links_category_id", "category_id"),
)


class Area(TimestampMixin, Base):
    __tablename__ = "areas"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    parent_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid, ForeignKey("areas.id", ondelete="SET NULL")
    )
    slug: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)

    parent: Mapped[Optional["Area"]] = relationship(remote_side=lambda: [Area.id])

    __table_args__ = (Index("ix_areas_parent_id", "parent_id"),)


class OcrVocabularyTerm(TimestampMixin, Base):
    __tablename__ = "ocr_vocabulary_terms"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    term: Mapped[str] = mapped_column(String(120), nullable=False)
    normalized_term: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)


class PublicDeviceAbuse(Base):
    __tablename__ = "public_device_abuse"

    device_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    violations: Mapped[int] = mapped_column(Integer, nullable=False, server_default="1")
    window_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    last_violation_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    blocked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))


class Business(TimestampMixin, Base):
    __tablename__ = "businesses"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False
    )
    area_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("areas.id", ondelete="RESTRICT"), nullable=False
    )
    slug: Mapped[str] = mapped_column(String(180), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    address: Mapped[Optional[str]] = mapped_column(Text)
    sub_area_text: Mapped[Optional[str]] = mapped_column(Text)
    phone: Mapped[Optional[str]] = mapped_column(String(40))
    zalo: Mapped[Optional[str]] = mapped_column(String(500))
    facebook: Mapped[Optional[str]] = mapped_column(String(500))
    website: Mapped[Optional[str]] = mapped_column(String(500))
    price_level: Mapped[Optional[int]] = mapped_column(SmallInteger)
    price_min: Mapped[Optional[int]] = mapped_column(Integer)
    price_max: Mapped[Optional[int]] = mapped_column(Integer)
    service_modes: Mapped[list[str]] = mapped_column(
        JSON, nullable=False, default=list, server_default=text("'[]'")
    )
    delivery_available: Mapped[Optional[bool]] = mapped_column(Boolean)
    delivery_info: Mapped[Optional[str]] = mapped_column(String(500))
    permanently_closed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    admin_modified: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, server_default="pending")
    location = mapped_column(Geography(geometry_type="POINT", srid=4326, spatial_index=False))
    has_location: Mapped[bool] = mapped_column(
        Boolean, Computed("location IS NOT NULL", persisted=True), nullable=False
    )
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    category: Mapped[Category] = relationship()
    categories: Mapped[list[Category]] = relationship(
        secondary=business_category_links, lazy="selectin"
    )
    area: Mapped[Area] = relationship()
    menu_items: Mapped[list["MenuItem"]] = relationship(
        back_populates="business", cascade="all, delete-orphan"
    )
    links: Mapped[list["BusinessLink"]] = relationship(
        back_populates="business", cascade="all, delete-orphan"
    )
    hours: Mapped[list["BusinessHour"]] = relationship(
        back_populates="business", cascade="all, delete-orphan"
    )
    images: Mapped[list["BusinessImage"]] = relationship(
        back_populates="business", cascade="all, delete-orphan"
    )

    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'approved', 'hidden')", name="ck_businesses_status"
        ),
        CheckConstraint("price_level IS NULL OR price_level BETWEEN 1 AND 4", name="ck_businesses_price_level"),
        CheckConstraint(
            "price_min IS NULL OR price_min >= 0",
            name="ck_businesses_price_min_nonnegative",
        ),
        CheckConstraint(
            "price_max IS NULL OR price_max >= 0",
            name="ck_businesses_price_max_nonnegative",
        ),
        CheckConstraint(
            "price_min IS NULL OR price_max IS NULL OR price_min <= price_max",
            name="ck_businesses_price_range",
        ),
        Index("ix_businesses_category_status", "category_id", "status"),
        Index("ix_businesses_area_status", "area_id", "status"),
        Index("ix_businesses_owner_id", "owner_id"),
        Index("ix_businesses_has_location", "has_location"),
        Index("ix_businesses_location_gist", "location", postgresql_using="gist"),
    )

    @property
    def category_ids(self) -> list[uuid.UUID]:
        secondary_ids = sorted(
            (category for category in self.categories if category.id != self.category_id),
            key=lambda category: (category.sort_order, category.name.casefold(), str(category.id)),
        )
        return [self.category_id, *(category.id for category in secondary_ids)]


class BusinessLink(TimestampMixin, Base):
    __tablename__ = "business_links"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    business_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    url: Mapped[str] = mapped_column(String(1000), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")

    business: Mapped[Business] = relationship(back_populates="links")

    __table_args__ = (
        CheckConstraint("kind IN ('social', 'review')", name="ck_business_links_kind"),
        Index("ix_business_links_business_order", "business_id", "sort_order"),
    )


class BusinessSuggestion(TimestampMixin, Base):
    __tablename__ = "business_suggestions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    business_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid, ForeignKey("businesses.id", ondelete="SET NULL")
    )
    payload: Mapped[dict[str, object]] = mapped_column(JSON, nullable=False)
    submitter_name: Mapped[Optional[str]] = mapped_column(String(160))
    submitter_contact: Mapped[Optional[str]] = mapped_column(String(320))
    note: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), nullable=False, server_default="pending")
    reviewed_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    review_note: Mapped[Optional[str]] = mapped_column(Text)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    business: Mapped[Optional[Business]] = relationship()
    reviewer: Mapped[Optional[User]] = relationship()

    __table_args__ = (
        CheckConstraint(
            "kind IN ('new_business', 'edit_business', 'closed_business', 'quality_complaint')",
            name="ck_business_suggestions_kind",
        ),
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_business_suggestions_status",
        ),
        Index("ix_business_suggestions_status_created", "status", "created_at"),
        Index("ix_business_suggestions_business_id", "business_id"),
    )


class MenuItem(TimestampMixin, Base):
    __tablename__ = "menu_items"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    business_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    category_name: Mapped[Optional[str]] = mapped_column(String(120))
    description: Mapped[Optional[str]] = mapped_column(Text)
    price: Mapped[Optional[int]] = mapped_column(Integer)
    image_url: Mapped[Optional[str]] = mapped_column(String(1000))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))

    business: Mapped[Business] = relationship(back_populates="menu_items")

    __table_args__ = (
        CheckConstraint("price IS NULL OR price >= 0", name="ck_menu_items_price"),
        Index("ix_menu_items_business_active", "business_id", "is_active"),
        Index("ix_menu_items_business_active_price", "business_id", "is_active", "price"),
    )


class BusinessHour(Base):
    __tablename__ = "business_hours"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    business_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False
    )
    weekday: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    opens_at: Mapped[time] = mapped_column(Time, nullable=False)
    closes_at: Mapped[time] = mapped_column(Time, nullable=False)

    business: Mapped[Business] = relationship(back_populates="hours")

    __table_args__ = (
        CheckConstraint("weekday BETWEEN 0 AND 6", name="ck_business_hours_weekday"),
        Index("ix_business_hours_business_weekday", "business_id", "weekday"),
    )


class BusinessImage(TimestampMixin, Base):
    __tablename__ = "business_images"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    business_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False
    )
    image_url: Mapped[str] = mapped_column(String(1000), nullable=False)
    alt_text: Mapped[Optional[str]] = mapped_column(String(300))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")

    business: Mapped[Business] = relationship(back_populates="images")

    __table_args__ = (Index("ix_business_images_business_order", "business_id", "sort_order"),)
