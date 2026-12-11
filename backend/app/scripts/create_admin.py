import asyncio
import getpass
import re

from sqlalchemy import select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import User


async def main() -> None:
    email = input("Admin email: ").strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise SystemExit("Email không hợp lệ.")
    password = getpass.getpass("Admin password (ít nhất 12 ký tự): ")
    if len(password) < 12:
        raise SystemExit("Mật khẩu admin phải có ít nhất 12 ký tự.")
    confirm = getpass.getpass("Nhập lại mật khẩu: ")
    if password != confirm:
        raise SystemExit("Mật khẩu xác nhận không khớp.")

    async with SessionLocal() as session:
        existing = await session.scalar(select(User.id).where(User.email == email))
        if existing is not None:
            raise SystemExit("Email đã tồn tại.")
        session.add(User(email=email, password_hash=hash_password(password), role="admin"))
        await session.commit()
    print(f"Đã tạo tài khoản admin: {email}")


if __name__ == "__main__":
    asyncio.run(main())
