from sqlalchemy import inspect

from app import migrations, models  # noqa: F401
from app.database import engine

migrations.upgrade(engine)
print("Cac bang trong database:", ", ".join(sorted(inspect(engine).get_table_names())))
