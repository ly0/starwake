"""Deterministic player reference from the same installed data as the server."""
import argparse
import csv
import io
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SIM = ROOT / 'internal/sim'
OUTPUT = ROOT / 'docs/fleet-158.csv'
BUILDERS = ['创始系列', '烛塔王朝', '游弋诸部', '翡港联邦', '衡枢协约']
FOUNDERS = ['轻型', '轻型', '工业', '勘探', '驱逐', '工业', '巡洋', '战列']


def directory():
    catalog = json.loads((SIM / 'catalog.json').read_text())
    speed = json.loads((SIM / 'galaxy.json').read_text())['warpSpeed']
    table = io.StringIO(newline='')
    writer = csv.writer(table)
    writer.writerow('型号 舰名 系列 舰种 船厂 用途 全长_m 舰体质量_kg 惯性修正 速度_m/s 跃迁_AU/s 高槽 中槽 低槽 改装槽 炮台位 发射器位 CPU_tf 电网_MW 校准值 普通货舱_m3 无人机舱_m3 带宽_Mbit/s 弹射管 舰载机舱_m3 信号半径_m 基础锁距_km 扫描分辨率_mm 停靠范围'.split())
    for i, (ship, frame, warp) in enumerate(zip(catalog['hulls'], catalog['frames'], speed, strict=True)):
        drive = ship['drive']
        sensor = ship['receiver']
        dock = ['常规', '低安及零安 · 空间站、大型及超大型城塞、超大型工程港' + ('、大型精炼站' if ship['code'].startswith('CI-') else ''), '低安或零安 · 获准的 XL 城塞'][ship.get('capital', 0)]
        group = FOUNDERS[i] if i < 8 else ship['group']
        lock = ['', ''] if ship.get('noLock') else [sensor['range'], sensor['resolution']]
        writer.writerow([ship['code'], ship['name'], group, ship['family'], BUILDERS[ship.get('yard', 0)],
                         ship['role'], ship['length'], drive['mass'], drive['inertia'], ship['speed'], warp,
                         *frame['slots'], frame['turrets'], frame['launchers'], frame['cpu'], ship['power'],
                         frame['calibration'], ship['hold'], frame['bay'], frame['bandwidth'],
                         ship.get('tubes', 0), ship.get('fighterBay', 0), sensor['signature'], *lock, dock])
    return table.getvalue().encode('utf-8-sig')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    data = directory()
    if args.check:
        if OUTPUT.read_bytes() != data:
            raise SystemExit('Fleet reference differs from the installed catalogue')
    else:
        OUTPUT.write_bytes(data)
    print(OUTPUT.name, len(data.splitlines()) - 1, 'hulls')
