"""Prova local isolada com registros sintéticos, sem acesso ao TrainingPeaks."""
import sqlite3
import unittest


class SyncProof(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.executescript("""
            CREATE TABLE associations (
                coach TEXT, athlete TEXT, selected INTEGER, authorized INTEGER,
                PRIMARY KEY (coach, athlete)
            );
            CREATE TABLE source_records (
                coach TEXT, athlete TEXT, kind TEXT, external_id TEXT, content TEXT,
                PRIMARY KEY (coach, athlete, kind, external_id)
            );
            INSERT INTO associations VALUES
                ('coach-a', 'example', 1, 1), ('coach-b', 'example', 1, 0);
        """)

    def poll(self, coach, read_records):
        with self.db:
            athletes = self.db.execute(
                "SELECT athlete FROM associations WHERE coach=? AND selected AND authorized",
                (coach,),
            ).fetchall()
            for (athlete,) in athletes:
                for kind, external_id, content in read_records(athlete):
                    self.db.execute("""
                        INSERT INTO source_records VALUES (?, ?, ?, ?, ?)
                        ON CONFLICT(coach, athlete, kind, external_id)
                        DO UPDATE SET content=excluded.content
                    """, (coach, athlete, kind, external_id, content))

    def test_repeat_and_update(self):
        records = [
            ("planned", "1", "Treino sintético"),
            ("completed", "1", "Atividade sintética"),
            ("comment", "1", "Comentário sintético"),
        ]
        self.poll("coach-a", lambda athlete: records)
        records[-1] = ("comment", "1", "Comentário sintético editado")
        self.poll("coach-a", lambda athlete: records)
        self.assertCountEqual(
            self.db.execute("SELECT kind, external_id, content FROM source_records").fetchall(),
            records,
        )

    def test_only_selected_authorized_associations_are_read(self):
        self.poll("coach-b", lambda athlete: self.fail("Associação sem aceite"))
        self.db.execute("UPDATE associations SET selected=0 WHERE coach='coach-a'")
        self.poll("coach-a", lambda athlete: self.fail("Associação desmarcada"))


if __name__ == "__main__":
    unittest.main()
