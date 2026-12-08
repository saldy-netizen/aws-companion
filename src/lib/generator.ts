import { LOGGERS, LoggerId, PinKind } from './loggers';
import { PinAssign, allocateAll, pinArg, pinLabel } from './pins';
import { SensorSpec, instruction, kindOf, outputLabel, rangeLabel, tagTop, tagBottom, isAnalog, calcMO } from './sensor';
import { ascii, todayStr } from './util';

export type Stat = 'Average' | 'Sample' | 'Maximum' | 'Minimum' | 'Totalize';
export const STATS: Stat[] = ['Average', 'Sample', 'Maximum', 'Minimum', 'Totalize'];
export const STAT_LABEL: Record<Stat, string> = { Average: 'Rata-rata', Sample: 'Sample', Maximum: 'Max', Minimum: 'Min', Totalize: 'Totalize' };

export type TableId = '1min' | '10min' | '1hr';
export const TABLE_DEFS: { id: TableId; label: string; name: string; interval: string }[] = [
  { id: '1min', label: '1 Menit', name: 'Data_1min', interval: '1,Min' },
  { id: '10min', label: '10 Menit', name: 'Data_10min', interval: '10,Min' },
  { id: '1hr', label: '1 Jam', name: 'Data_1hr', interval: '1,Hr' },
];

export interface RebuildSensor {
  uid: string;
  label: string;
  enabled: boolean;
  spec: SensorSpec;
  stats: Stat[];
  preferredPin?: { kind: PinKind; n: number };
}

export interface StationConfig {
  name: string;
  logger: LoggerId;
  scan: number;
  tables: TableId[];
}

const statLine = (st: Stat, v: string) => {
  switch (st) {
    case 'Average': return `Average(1,${v},FP2,False)`;
    case 'Sample': return `Sample(1,${v},FP2)`;
    case 'Maximum': return `Maximum(1,${v},FP2,False,False)`;
    case 'Minimum': return `Minimum(1,${v},FP2,False,False)`;
    case 'Totalize': return `Totalize(1,${v},FP2,False)`;
  }
};

export function allocateSensors(logger: LoggerId, sensors: RebuildSensor[]) {
  const l = LOGGERS[logger];
  return allocateAll(
    l,
    sensors
      .filter((s) => s.enabled)
      .map((s) => {
        const k = kindOf(s.spec);
        return {
          id: s.uid,
          kind: k,
          preferred: s.preferredPin && s.preferredPin.kind === k ? s.preferredPin.n : undefined,
        };
      }),
  );
}

function loggedVars(s: RebuildSensor): string[] {
  const sp = s.spec;
  if (sp.output === 'serial') {
    if (sp.serialProto === 'handyport_c1' || sp.serialProto === 'handyport_comme') return [];
    if (sp.serialProto === 'gill_rs232' || sp.serialProto === 'gill_rs485_conv' || sp.serialProto === 'gill_rs485_direct') {
      return ['WS_meas', 'WD_meas'];
    }
    if (sp.serialProto === 'rmy86000_rs485') return [];
    return [sp.varName];
  }
  if (sp.output === 'sdi12' && sp.sdiArraySize) {
    if (sp.varName === 'CH201Data' || sp.varName === 'CH200Data') return ['BattV_2', 'Batt_Current', 'Load_Current'];
    if (sp.varName === 'SGILLA') return ['WS_meas', 'WD_meas'];
    if (sp.varName === 'CS475') return ['WL_meas'];
    return [`${sp.varName}(1)`];
  }
  return [sp.varName];
}

export function generateProgram(cfg: StationConfig, all: RebuildSensor[]): { code: string; assign: Record<string, PinAssign | null> } {
  const l = LOGGERS[cfg.logger];
  const sensors = all.filter((s) => s.enabled);
  const { out: assign } = allocateSensors(cfg.logger, all);
  const date = todayStr();
  const L: string[] = [];
  L.push(`'${l.label} Series Datalogger`);
  L.push(`'Stasiun   : ${cfg.name || 'AWS'}`);
  L.push(`'Dibuat    : ${date} oleh AWS Companion Generator (IRM)`);
  L.push(`'Panduan   : Pengkabelan AWS Digitalisasi Resystem`);
  L.push(`'Scan Rate : ${cfg.scan} detik`);
  L.push(`'`);
  L.push(`'--- Alokasi pin kabel ---`);
  sensors.forEach((s) => {
    const a = assign[s.uid];
    L.push(`'  ${(a ? pinLabel(l, a.kind, a.n) : 'TIDAK ADA PIN KOSONG').padEnd(18)} : ${s.label} (${s.spec.varName})`);
  });
  L.push('');

  const declared = new Set<string>(['PTemp_C', 'BattV']);
  const serialOpens: string[] = [];
  const addPub = (name: string, line?: string) => {
    if (declared.has(name)) return;
    declared.add(name);
    L.push(line ?? `Public ${name}`);
  };

  L.push('Public PTemp_C, BattV');

  sensors.forEach((s) => {
    const sp = s.spec;
    const a = assign[s.uid];

    if (sp.output === 'serial') {
      const port = a ? pinArg(l, 'com', a.n) : 'ComC1';
      if (sp.serialProto === 'gill_rs232' || sp.serialProto === 'gill_rs485_conv' || sp.serialProto === 'gill_rs485_direct') {
        const pname = port === 'ComC3' ? 'GILLPORT' : port;
        if (port === 'ComC3') L.push('Const GILLPORT = ComC3');
        addPub('SGILL', 'Public SGILL As String * 100');
        addPub('SGILLA', 'Public SGILLA(15) As String');
        if (sp.serialProto === 'gill_rs232') {
          L.push('Alias SGILLA(2)= WD_meas');
          L.push('Alias SGILLA(1)= WS_meas');
        } else {
          L.push('Alias SGILLA(2)= WS_meas');
          L.push('Alias SGILLA(1)= WD_meas');
        }
        addPub('WS');
        addPub('WD');
        addPub('UNR', 'Public UNR As Long');
        serialOpens.push(`SerialOpen(${pname},${sp.serialBaud},3,0,500)`);
      } else if (sp.serialProto === 'rmy86000_rs485') {
        addPub('RMString', 'Public RMString As String * 100');
        addPub('NBytesReturned', 'Public NBytesReturned As Long');
        serialOpens.push(`SerialOpen(${port},${sp.serialBaud},0,0,500,4)`);
      } else if (sp.serialProto === 'ptb330_rs232') {
        const pname = port === 'ComC5' ? 'PTBPORT' : port;
        if (port === 'ComC5') L.push('Const PTBPORT = ComC5');
        addPub('SPTB', 'Public SPTB As String * 100');
        addPub('SPTBA', 'Public SPTBA(3)');
        addPub(sp.varName);
        addPub('PA');
        addPub('NR', 'Public NR As Long');
        serialOpens.push(`SerialOpen(${pname},${sp.serialBaud},0,0,500)`);
      } else if (sp.serialProto === 'handyport_c1' || sp.serialProto === 'handyport_comme') {
        serialOpens.push(`SerialOpen(${port},${sp.serialBaud},0,0,${sp.serialProto === 'handyport_comme' ? 10000 : 500})`);
      } else {
        addPub(`${sp.varName}_Str`, `Public ${sp.varName}_Str As String * 100`);
        addPub(`NBytes_${sp.varName}`, `Public NBytes_${sp.varName} As Long`);
        serialOpens.push(`SerialOpen(${port},${sp.serialBaud},0,0,500)`);
      }
      return;
    }

    if (sp.output === 'sdi12' && sp.sdiArraySize) {
      addPub(sp.varName, `Public ${sp.varName}(${sp.sdiArraySize})`);
      if (sp.varName === 'CH201Data' || sp.varName === 'CH200Data') {
        ['BattV_2', 'Batt_Current', 'Load_Current', 'ChgIn1', 'ChgIn2', 'ChgTempC', 'ChgState', 'ChgSource', 'ChkBatt'].forEach((alias, idx) => {
          declared.add(alias);
          L.push(`Alias ${sp.varName}(${idx + 1}) = ${alias}`);
        });
      } else if (sp.varName === 'SGILLA') {
        declared.add('WS_meas');
        declared.add('WD_meas');
        L.push('Alias SGILLA(1)= WS_meas');
        L.push('Alias SGILLA(2)= WD_meas');
        addPub('WS');
        addPub('WD');
      } else if (sp.varName === 'CS475') {
        declared.add('WL_meas');
        L.push('Alias CS475(2) = WL_meas');
      }
      return;
    }

    addPub(sp.varName);
    if (sp.output === 'prt4w') {
      addPub(`${sp.varName}_RsRo`);
      if (sp.postFormula?.includes('WT_Corr')) addPub('WT_Corr');
      if (sp.postFormula?.includes('WT_meas_cal')) addPub('WT_meas_cal');
      if (sp.postFormula?.includes('WT =')) addPub('WT');
    }
    if (sp.postFormula) {
      if (sp.postFormula.includes('TA =')) addPub('TA');
      if (sp.postFormula.includes('RH =')) addPub('RH');
      if (sp.postFormula.includes('SR =')) addPub('SR');
      if (sp.postFormula.includes('WL =')) addPub('WL');
      if (sp.postFormula.includes('WL_meas =')) addPub('WL_meas');
      if (sp.postFormula.includes('WL_Total =')) addPub('WL_Total');
      if (sp.postFormula.includes('ORA =')) addPub('ORA');
    }
  });

  L.push('');
  L.push('Units PTemp_C=Deg C');
  L.push('Units BattV=Volt');
  sensors.forEach((s) => {
    if (s.spec.unit.trim() && s.spec.output !== 'serial' && !s.spec.sdiArraySize) {
      L.push(`Units ${s.spec.varName}=${s.spec.unit.trim()}`);
    }
  });
  L.push('');

  const tables = TABLE_DEFS.filter((t) => cfg.tables.includes(t.id));
  for (const t of tables) {
    L.push(`'--- Tabel data ${t.label} ---`);
    L.push(`DataTable(${t.name},True,-1)`);
    L.push(`  DataInterval(0,${t.interval},10)`);
    sensors.forEach((s) => {
      const vars = loggedVars(s);
      vars.forEach((v) => s.stats.forEach((st) => L.push(`  ${statLine(st, v)}`)));
    });
    L.push('EndTable');
    L.push('');
  }

  L.push('BeginProg');
  serialOpens.forEach((so) => L.push(`  ${so}`));
  L.push(`  Scan(${cfg.scan},Sec,0,0)`);
  L.push(`    PanelTemp(PTemp_C,${l.notch})`);
  L.push('    Battery(BattV)');
  sensors.forEach((s) => {
    const a = assign[s.uid];
    L.push('');
    if (!a) {
      L.push(`    ' !! ${s.label} (${s.spec.varName}) belum mendapat pin - pin ${l.label} penuh.`);
      return;
    }
    L.push(`    ' ${s.label} | Pin: ${pinLabel(l, a.kind, a.n)} | Output: ${outputLabel(s.spec)} | Range: ${rangeLabel(s.spec)}`);
    if (isAnalog(s.spec.output)) {
      const c = calcMO(s.spec);
      const unitEl = s.spec.output === 'ma' && s.spec.maMode === 'rg' ? 'mA' : 'mV';
      L.push(`    ' Hitungan: X ${c.xMin}..${c.xMax} ${unitEl} -> Y ${s.spec.yMin}..${s.spec.yMax} ${s.spec.unit}`.trimEnd());
    }
    L.push(`    ${tagTop(s.spec, 'Dibuat', date)}`);
    const inst = instruction(s.spec, l, a.n);
    inst.split('\n').forEach((line) => L.push(`    ${line}`));
    L.push(`    ${tagBottom(s.spec)}`);
  });
  L.push('');
  tables.forEach((t) => L.push(`    CallTable ${t.name}`));
  L.push('  NextScan');
  L.push('EndProg');
  return { code: ascii(L.join('\n')) + '\n', assign };
}
