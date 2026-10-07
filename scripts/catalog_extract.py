"""Extract the source PDF locally. Run with Python + pdfplumber; never uploads data."""
from pathlib import Path
from collections import defaultdict
from decimal import Decimal
import argparse
import hashlib
import json
import re
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
PRICE = re.compile(r"^-?\d[\d.]*,\d{2}$")

def key(value):
    return ''.join(c for c in unicodedata.normalize('NFKD', value.lower()) if not unicodedata.combining(c))

def normalize(value):
    value = re.sub(r'\s+', ' ', value).strip().lower()
    fixes = {'painell': 'painel', 'quadrad8': 'quadrado', 'baqueta': 'banqueta',
             'vasso': 'vaso', 'souplast': 'sousplat', 'launge': 'lounge',
             'beje': 'bege', 'tencionadas': 'tensionadas', 'tripe': 'tripé'}
    for before, after in fixes.items():
        value = re.sub(r'\b' + before + r'\b', after, value)
    return value[:1].upper() + value[1:]

def classify(value):
    name = key(value)
    groups = [
        ('Serviços', r'frete|montagem|desmontagem|instalacao|aproveitamento|locacao dupla|entrega', 'service'),
        ('Assentos', r'banco|banquinho|banqueta|cadeira|poltrona|sofa|diva\b|pufe|namoradeira|chesterfield', 'rental'),
        ('Mesas e aparadores', r'mesa|mesinha|aparador|tampo|comoda|armario|buffet', 'rental'),
        ('Iluminação', r'lustre|luminaria|led|iluminado|lampada|filamento|canhoes de luz|lanterna', 'rental'),
        ('Tecidos e tapetes', r'tapete|tecido|malha|passarela|carpete|toalha|guardanapo|trilho|fechamento|jacar', 'rental'),
        ('Vasos e arranjos', r'vaso|vasinho|arranjo|flor|flores|solitario|cachepo|mosquitinho|buchinho|tulipa', 'rental'),
        ('Estruturas e painéis', r'painel|estrutura|arco|coluna|portal|porta\b|pergolado|trelica|muro|palco|tablado|tela|torre|cilindro', 'rental'),
        ('Utensílios', r'bandeja|sousplat|taca|anel de acrilico', 'rental'),
    ]
    for category, pattern, kind in groups:
        if re.search(pattern, name):
            return category, kind
    return 'Decoração', 'rental'

def financial(value, price):
    return price < 0 or bool(re.search(r'^(pago\b|valor devedor|valor ja pago|valor locacao passada)', key(value)))

def extract(pdf_path):
    import pdfplumber
    rows = []
    with pdfplumber.open(pdf_path) as pdf:
        for page_number, page in enumerate(pdf.pages, 1):
            groups = defaultdict(list)
            for word in page.extract_words():
                groups[round(word['top'], 1)].append(word)
            pending = None
            for top, words in sorted(groups.items()):
                # Column coordinates belong to this source's repeated table headings.
                desc = ' '.join(w['text'] for w in words if w['x0'] < 455)
                unit = ' '.join(w['text'] for w in words if 455 <= w['x0'] < 525)
                prices = [w['text'] for w in words if w['x0'] >= 525 and PRICE.fullmatch(w['text'])]
                if prices and desc:
                    pending = {'page': page_number, 'top': top, 'description': desc,
                               'raw_unit': unit, 'price': prices[-1]}
                    rows.append(pending)
                elif pending and not desc and unit:
                    pending['raw_unit'] = (pending['raw_unit'] + ' ' + unit).strip()
    return rows

def prepare(rows, source_file):
    items, excluded = [], []
    for index, row in enumerate(rows, 1):
        price = Decimal(row['price'].replace('.', '').replace(',', '.'))
        source_id = f'{source_file}:p{row["page"]}:y{row["top"]}'
        source = {'file': source_file, **row}
        if financial(row['description'], price):
            excluded.append({'source_id': source_id, 'reason': 'Registro financeiro ou preço negativo; não importar como item.', 'source': source})
            continue
        name = normalize(row['description'])
        category, kind = classify(name)
        raw_unit = row['raw_unit']
        unit = 'serviço' if kind == 'service' else 'unidade'
        if raw_unit == 'metros':
            unit = 'metro'
        elif raw_unit == 'pacotes':
            unit = 'pacote'
        flags = []
        if raw_unit:
            flags.append('Confirmar unidade/quantidade: coluna original mistura estoque e dimensões')
        elif kind == 'rental':
            flags.append('Confirmar unidade de cobrança')
        if price <= Decimal('1.10') and kind == 'service':
            flags.append('Preço de serviço muito baixo: confirmar antes de cobrar')
        if re.search(r'\bvenda\b|\breposicao\b', key(name)):
            flags.append('Confirmar se é locação, venda ou reposição')
        if re.match(r'^\d+\s', name):
            flags.append('Quantidade embutida na descrição: confirmar nome')
        # Preserve dimension strings exactly; a decimal in Unid is never assumed stock.
        dimensions = raw_unit if raw_unit and raw_unit not in ('metros', 'pacotes') and not raw_unit.isdigit() else None
        items.append({'source_id': source_id, 'code': f'CAT-{index:04d}', 'name': name,
                      'original_name': row['description'], 'kind': kind, 'category': category,
                      'unit': unit, 'unit_price': float(price), 'physical_quantity': None,
                      'dimensions': dimensions, 'notes': f'Importado do catálogo, página {row["page"]}. Conferir dados originais antes de assumir disponibilidade.',
                      'active': True, 'review_flags': flags, 'source': source})
    duplicates = defaultdict(list)
    for item in items:
        duplicates[key(item['name'])].append(item)
    for group in duplicates.values():
        if len(group) > 1:
            divergent = len({i['unit_price'] for i in group}) > 1
            for item in group:
                item['review_flags'].append('Nome repetido com preços divergentes' if divergent else 'Nome e preço repetidos; confirmar antes de unificar')
    return items, excluded

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pdf', type=Path, default=ROOT / 'Itens_1786897637163.pdf')
    args = parser.parse_args()
    rows = extract(args.pdf)
    items, excluded = prepare(rows, args.pdf.name)
    output = ROOT / 'data'
    output.mkdir(exist_ok=True)
    files = {'catalog-source.json': rows, 'catalog.json': items,
             'catalog-review.json': {'excluded': excluded, 'review': [{'source_id': i['source_id'], 'name': i['name'], 'flags': i['review_flags']} for i in items if i['review_flags']]},
             'catalog-manifest.json': {'source_file': args.pdf.name, 'sha256': hashlib.sha256(args.pdf.read_bytes()).hexdigest(), 'source_rows': len(rows), 'importable_items': len(items), 'excluded_rows': len(excluded), 'category_counts': {c: sum(i['category'] == c for i in items) for c in sorted({i['category'] for i in items})}}}
    for name, value in files.items():
        (output / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    print(f'{len(rows)} linhas extraídas; {len(items)} itens; {len(excluded)} exclusões preservadas.')

if __name__ == '__main__':
    main()
