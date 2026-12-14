import re
from pathlib import Path


def test_alembic_revision_ids_fit_version_column():
    versions_path = Path(__file__).parents[1] / "alembic" / "versions"
    revision_pattern = re.compile(r"^revision\s*=\s*['\"]([^'\"]+)['\"]", re.MULTILINE)

    for migration_path in versions_path.glob("*.py"):
        match = revision_pattern.search(migration_path.read_text())
        assert match is not None, f"{migration_path.name} is missing its revision ID"
        assert len(match.group(1)) <= 32, (
            f"{migration_path.name} revision ID exceeds alembic_version.version_num"
        )
