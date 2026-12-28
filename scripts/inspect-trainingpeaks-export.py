"""Inspeciona a estrutura do Workout Summary sem exibir dados dos treinos."""
import argparse
import csv
from pathlib import Path


def inspect_export(path: Path) -> list[tuple[str, int]]:
    if path.stat().st_size > 16 * 1024 * 1024:
        raise ValueError("Selecione um período menor (limite de 16 MiB).")
    with path.open(encoding="utf-8-sig", newline="") as source:
        first_line = source.readline()
        delimiter = csv.Sniffer().sniff(first_line, delimiters=",;\t").delimiter
        source.seek(0)
        rows = csv.reader(source, delimiter=delimiter, strict=True)
        headers = [field.strip() for field in next(rows)]
        if any(not h or not h.isprintable() or len(h) > 100 for h in headers):
            raise ValueError("Cabeçalho inválido.")
        if len(set(headers)) != len(headers):
            raise ValueError("Existem colunas com o mesmo nome.")
        counts = [0] * len(headers)
        for row in rows:
            if not row:
                continue
            if len(row) != len(headers):
                raise ValueError(f"Quantidade de colunas inválida na linha {rows.line_num}.")
            for index, value in enumerate(row):
                if value.strip():
                    counts[index] += 1
    return list(zip(headers, counts))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    args = parser.parse_args()
    try:
        fields = inspect_export(args.csv)
    except (OSError, UnicodeError, csv.Error, ValueError) as error:
        parser.exit(1, f"Não foi possível inspecionar o CSV: {error}\n")
    for field, count in fields:
        print(f"{field}\t{count}")
