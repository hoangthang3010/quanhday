"""Add configurable OCR service vocabulary."""

import unicodedata
import uuid

from alembic import op
import sqlalchemy as sa

revision = "0007_ocr_vocabulary"
down_revision = "0006_business_delivery_closed"
branch_labels = None
depends_on = None

DEFAULT_TERMS = (
    "bún chả", "bún cá chấm", "cơm bình dân", "cơm tự chọn", "gội đầu",
    "gội đầu dưỡng sinh", "làm móng", "phở bò", "bún bò Huế", "bún đậu mắm tôm",
    "bún riêu", "bún mọc", "cơm tấm", "bánh mì", "bánh cuốn", "gỏi cuốn",
    "chả cá", "miến lươn", "trà sữa", "cà phê", "phở gà", "phở cuốn",
    "bún thang", "bún ốc", "bún măng vịt", "bún ngan", "bún hải sản",
    "bún chả cá", "bún cá rô đồng", "bún cá cay", "bún cá ngừ", "bún thịt nướng",
    "bún nem nướng", "bún đậu", "bún mắm", "bún nước lèo", "bún sứa",
    "bún mọc sườn", "bún riêu cua", "bún bò Nam Bộ", "bún bò trộn",
    "miến gà", "miến trộn", "miến cua", "miến xào", "phở xào", "phở trộn",
    "phở cuốn bò", "phở áp chảo", "mì trộn", "mì xào", "mì cay", "mì vằn thắn",
    "mì quảng", "mì hoành thánh", "hủ tiếu", "hủ tiếu Nam Vang", "bánh đa cua",
    "bánh đa cá", "bánh đa trộn", "bánh đa bò", "bánh canh", "bánh canh cua",
    "bánh xèo", "bánh khọt", "bánh bèo", "bánh nậm", "bánh bột lọc",
    "bánh ướt", "bánh hỏi", "bánh giò", "bánh đúc", "bánh gối",
    "nem rán", "nem cua bể", "nem nướng", "nem lụi", "chả giò", "chả mực",
    "chả cá Lã Vọng", "cá kho tộ", "cá nướng", "lẩu thái", "lẩu riêu cua",
    "lẩu bò", "lẩu gà", "lẩu hải sản", "lẩu nấm", "nướng BBQ", "đồ nướng",
    "cơm gà", "cơm rang", "cơm chiên", "cơm niêu", "cơm văn phòng",
    "cơm suất", "cơm hộp", "cơm sườn", "cơm cá", "cơm cuộn", "cơm trộn",
    "xôi xéo", "xôi gà", "xôi mặn", "cháo lòng", "cháo sườn", "cháo gà",
    "cháo trai", "cháo ếch", "súp cua", "gà rán", "gà nướng", "gà ủ muối",
    "vịt quay", "vịt om sấu", "vịt nướng", "bò lúc lắc", "bò sốt vang",
    "bò né", "bò kho", "thịt xiên nướng", "xúc xích", "bánh tráng trộn",
    "bánh tráng nướng", "khoai tây chiên", "ngô chiên", "salad", "pizza",
    "burger", "hamburger", "sandwich", "hotdog", "sushi", "sashimi",
    "tokbokki", "kimbap", "kim chi", "gà sốt cay", "cơm gà xối mỡ",
    "chè khúc bạch", "chè thái", "chè sen", "chè bưởi", "tào phớ",
    "sữa chua", "kem", "bánh ngọt", "bánh sinh nhật", "bánh tiramisu",
    "bánh su kem", "bánh mì que", "bánh bao", "bánh donut", "trà đào",
    "trà chanh", "trà tắc", "trà sen", "trà trái cây", "trà ô long",
    "trà matcha", "trà thái", "nước ép", "sinh tố", "nước mía",
    "nước dừa", "cacao", "sữa chua trân châu", "cà phê sữa", "cà phê muối",
    "cà phê trứng", "bạc xỉu", "đá xay", "nước ngọt", "bia hơi",
    "gội đầu dưỡng sinh", "cắt tóc nam", "cắt tóc nữ", "nhuộm tóc",
    "uốn tóc", "duỗi tóc", "nối tóc", "spa", "massage", "massage body",
    "massage chân", "chăm sóc da", "điều trị mụn", "triệt lông",
    "nail", "làm nail", "sơn gel", "đắp móng", "nối mi", "uốn mi",
    "phun xăm", "phun môi", "phun mày", "xăm hình", "chăm sóc móng",
    "giặt là", "giặt sấy", "sửa chữa điện thoại", "sửa xe máy",
    "rửa xe", "trông giữ xe", "siêu thị mini", "tạp hóa", "nhà thuốc",
    "phòng khám", "nha khoa", "thú y", "cửa hàng tiện lợi",
)


def _normalized(value: str) -> str:
    folded = unicodedata.normalize("NFD", value)
    folded = "".join(char for char in folded if unicodedata.category(char) != "Mn")
    return folded.lower().replace("đ", "d")


def upgrade() -> None:
    op.create_table(
        "ocr_vocabulary_terms",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("term", sa.String(length=120), nullable=False),
        sa.Column("normalized_term", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("normalized_term", name="uq_ocr_vocabulary_terms_normalized_term"),
    )
    op.bulk_insert(
        sa.table(
            "ocr_vocabulary_terms",
            sa.column("id", sa.Uuid(as_uuid=True)),
            sa.column("term", sa.String()),
            sa.column("normalized_term", sa.String()),
        ),
        [
            {"id": uuid.uuid4(), "term": term, "normalized_term": _normalized(term)}
            for term in dict.fromkeys(DEFAULT_TERMS)
        ],
    )


def downgrade() -> None:
    op.drop_table("ocr_vocabulary_terms")
