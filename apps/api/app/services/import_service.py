from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.db.models import Poem, PoemLine, SourceDataset


class ImportService:
    def import_records(
        self,
        session: Session,
        records: list[dict[str, Any]],
        *,
        source_dataset_id: str,
        data_version: str,
    ) -> int:
        imported = 0
        for record in records:
            poem_id = str(record["id"])
            poem = session.get(Poem, poem_id)
            if poem is None:
                poem = Poem(
                    id=poem_id,
                    source_dataset_id=source_dataset_id,
                    title=str(record["title"]),
                    author=str(record.get("author", "")),
                    dynasty=str(record["dynasty"]),
                    source_url=str(record["sourceUrl"]),
                    data_version=data_version,
                )
                session.add(poem)
            else:
                poem.title = str(record["title"])
                poem.author = str(record.get("author", ""))
                poem.dynasty = str(record["dynasty"])
                poem.source_url = str(record["sourceUrl"])
                poem.data_version = data_version

            for index, line in enumerate(record.get("lines", [])):
                line_text = str(line).strip()
                if not line_text:
                    continue
                line_id = f"{poem_id}:{index}"
                poem_line = session.get(PoemLine, line_id)
                if poem_line is None:
                    poem_line = PoemLine(
                        id=line_id,
                        poem_id=poem_id,
                        line_index=index,
                        line_text=line_text,
                        line_length=len(line_text),
                    )
                    session.add(poem_line)
                else:
                    poem_line.line_text = line_text
                    poem_line.line_length = len(line_text)
            imported += 1

        session.commit()
        return imported

    def ensure_source_dataset(
        self,
        session: Session,
        *,
        source_dataset_id: str,
        repository: str,
        commit_sha: str,
        license_name: str,
        source_url: str,
        data_version: str,
    ) -> SourceDataset:
        dataset = session.get(SourceDataset, source_dataset_id)
        if dataset is None:
            dataset = SourceDataset(
                id=source_dataset_id,
                repository=repository,
                commit_sha=commit_sha,
                license=license_name,
                source_url=source_url,
                data_version=data_version,
                status="imported",
            )
            session.add(dataset)
        return dataset
