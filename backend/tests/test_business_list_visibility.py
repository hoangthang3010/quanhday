import asyncio
from types import SimpleNamespace

from sqlalchemy.dialects import postgresql

from app.services.businesses import list_businesses


class QueryCapturingSession:
    def __init__(self):
        self.statements = []

    async def scalar(self, statement):
        self.statements.append(statement)
        return 0

    async def execute(self, statement):
        self.statements.append(statement)
        return SimpleNamespace(all=lambda: [])


def test_public_business_listing_excludes_permanently_closed_records():
    session = QueryCapturingSession()

    asyncio.run(list_businesses(session))

    assert len(session.statements) == 3
    for statement in session.statements:
        sql = str(statement.compile(dialect=postgresql.dialect()))
        assert "permanently_closed IS false" in sql
