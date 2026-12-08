export const SAMPLE_FILENAME = 'AWS_Contoh_Eksisting.CR1';

export const SAMPLE_PROGRAM = `'CR1000 Series Datalogger
'Contoh program AWS eksisting - Stasiun Cuaca Otomatis
'Sensor: Angin, Suhu/RH, Tekanan, Hujan, Radiasi Surya
'Pemrogram: Tim Teknisi AWS

'--- Deklarasi variabel ---
Public PTemp_C, BattV
Public WS_ms, WD_deg
Public AirTC, RH_pct
Public BP_hPa
Public Rain_mm
Public Slr_Wm2
Public DewPoint_C

Units PTemp_C=Deg C
Units BattV=Volt
Units WS_ms=m/s
Units WD_deg=Deg
Units AirTC=Deg C
Units RH_pct=%
Units BP_hPa=hPa
Units Rain_mm=mm
Units Slr_Wm2=W/m2
Units DewPoint_C=Deg C

'--- Tabel data 1 menit ---
DataTable(Data_1min,True,-1)
  DataInterval(0,1,Min,10)
  Average(1,WS_ms,FP2,False)
  Maximum(1,WS_ms,FP2,False,False)
  Sample(1,WD_deg,FP2)
  Average(1,AirTC,FP2,False)
  Average(1,RH_pct,FP2,False)
  Average(1,BP_hPa,FP2,False)
  Totalize(1,Rain_mm,FP2,False)
  Average(1,Slr_Wm2,FP2,False)
  Average(1,DewPoint_C,FP2,False)
EndTable

'--- Tabel data 1 jam ---
DataTable(Data_1hr,True,-1)
  DataInterval(0,60,Min,10)
  Average(1,WS_ms,FP2,False)
  Maximum(1,WS_ms,FP2,False,False)
  Sample(1,WD_deg,FP2)
  Average(1,AirTC,FP2,False)
  Maximum(1,AirTC,FP2,False,False)
  Minimum(1,AirTC,FP2,False,False)
  Average(1,RH_pct,FP2,False)
  Average(1,BP_hPa,FP2,False)
  Totalize(1,Rain_mm,FP2,False)
  Average(1,Slr_Wm2,FP2,False)
EndTable

PreserveVariables

'--- Program utama ---
BeginProg
  Scan(5,Sec,0,0)
    PanelTemp(PTemp_C,_50Hz)
    Battery(BattV)

    'Anemometer (kecepatan angin) - P1
    PulseCount(WS_ms,1,1,1,1,0.098,0)

    'Wind vane (arah angin) 0-5V - SE1
    VoltSE(WD_deg,1,mV5000,1,0,0,_50Hz,0.072,0)

    'Suhu udara 0-1V = -40..60 C - SE2
    VoltSE(AirTC,1,mV2500,2,0,0,_50Hz,0.1,-40)

    'Kelembaban relatif 0-1V = 0..100 % - SE3
    VoltSE(RH_pct,1,mV2500,3,0,0,_50Hz,0.1,0)

    'Tekanan udara digital SDI-12 - C1
    SDI12Recorder(BP_hPa,1,"0","M!",1,0)

    'Curah hujan tipping bucket 0.2 mm - P2
    PulseCount(Rain_mm,1,2,2,0,0.2,0)

    'Radiasi surya (differential 3 = SE5/SE6)
    VoltDiff(Slr_Wm2,1,mV250,3,True,0,_50Hz,5,0)

    'Rumus tambahan
    If Slr_Wm2<0 Then Slr_Wm2=0
    DewPoint(DewPoint_C,AirTC,RH_pct)

    CallTable Data_1min
    CallTable Data_1hr
  NextScan
EndProg
`;
