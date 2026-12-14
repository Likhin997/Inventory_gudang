import React, { useState } from 'react';
import {
  Calculator,
  Plus,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  Clock,
  User,
  Sliders,
  Trash2
} from 'lucide-react';
import { InventoryService } from '../../services/storageService';
import { StockOpname, StockOpnameItem } from '../../types/inventory';
import { exportToExcel, exportPDFTable } from '../../utils/exportUtils';

export const StockOpnameView: React.FC = () => {
  const service = InventoryService.getInstance();
  const isSuperAdmin = service.currentUser?.role === 'SUPERADMIN';
  const [showNewOpnameModal, setShowNewOpnameModal] = useState(false);
  const [opnameNotes, setOpnameNotes] = useState('Stock Opname Rutin Akhir Bulan');
  const [opnameCategoryFilter, setOpnameCategoryFilter] = useState('ALL');

  // Working Opname Items state
  const [opnameItems, setOpnameItems] = useState<StockOpnameItem[]>([]);
  const [pendingSaveMode, setPendingSaveMode] = useState<'NOTE_ONLY' | 'AUTO_ADJUST' | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [deleteTargetOpname, setDeleteTargetOpname] = useState<StockOpname | null>(null);

  const handleStartNewOpname = () => {
    const list = service.items
      .filter(i => opnameCategoryFilter === 'ALL' || i.categoryType === opnameCategoryFilter)
      .map(item => ({
        id: `opd-${item.id}-${Date.now()}`,
        itemId: item.id,
        itemCode: item.code,
        itemName: item.name,
        categoryType: item.categoryType,
        unit: item.unit,
        systemStock: item.currentStock,
        physicalStock: item.currentStock,
        difference: 0,
        notes: ''
      }));

    setOpnameItems(list);
    setPendingSaveMode(null);
    setValidationErrors([]);
    setSaveFeedback(null);
    setShowNewOpnameModal(true);
  };

  const handlePhysicalStockChange = (idx: number, newPhysical: number) => {
    const next = [...opnameItems];
    const safePhysical = Number.isFinite(newPhysical) ? newPhysical : 0;
    const diff = safePhysical - next[idx].systemStock;
    next[idx].physicalStock = safePhysical;
    next[idx].difference = diff;
    setOpnameItems(next);
  };

  const handleRequestSaveValidation = (autoApplyAdjustments: boolean) => {
    if (autoApplyAdjustments && !isSuperAdmin) {
      setSaveFeedback({
        type: 'error',
        message: 'Akses ditolak: hanya Super Admin yang dapat menyimpan dan menyesuaikan stok sistem otomatis.'
      });
      return;
    }

    const errors: string[] = [];
    if (!opnameNotes.trim()) {
      errors.push('Catatan Sesi Opname wajib diisi.');
    }
    if (opnameItems.length === 0) {
      errors.push('Tidak ada daftar barang untuk disimpan.');
    }
    const invalidNegative = opnameItems.filter(item => item.physicalStock < 0 || !Number.isFinite(item.physicalStock));
    if (invalidNegative.length > 0) {
      errors.push(`Terdapat ${invalidNegative.length} barang dengan nilai stok fisik negatif atau tidak valid.`);
    }

    setValidationErrors(errors);
    setPendingSaveMode(autoApplyAdjustments ? 'AUTO_ADJUST' : 'NOTE_ONLY');
  };

  const handleConfirmSaveOpname = () => {
    if (!pendingSaveMode || validationErrors.length > 0) return;

    const autoApplyAdjustments = pendingSaveMode === 'AUTO_ADJUST';
    if (autoApplyAdjustments && !isSuperAdmin) {
      setSaveFeedback({
        type: 'error',
        message: 'Akses ditolak: hanya Super Admin yang dapat menyimpan dan menyesuaikan stok sistem otomatis.'
      });
      setPendingSaveMode(null);
      return;
    }

    try {
      service.createStockOpname({
        notes: opnameNotes.trim(),
        items: opnameItems,
        autoAdjust: isSuperAdmin ? autoApplyAdjustments : false
      });

      setSaveFeedback({
        type: 'success',
        message: autoApplyAdjustments
          ? 'Stock Opname berhasil disimpan dan stok sistem telah disesuaikan otomatis.'
          : 'Stock Opname berhasil disimpan sebagai catatan audit (stok sistem tidak berubah).'
      });
      setPendingSaveMode(null);
      setShowNewOpnameModal(false);
    } catch (err: any) {
      setSaveFeedback({
        type: 'error',
        message: err?.message || 'Gagal menyimpan Stock Opname.'
      });
      setPendingSaveMode(null);
    }
  };

  const handleExportOpnameExcel = (opname: StockOpname) => {
    const data = opname.items.map((item, idx) => ({
      No: idx + 1,
      'Kode Barang': item.itemCode,
      'Nama Barang': item.itemName,
      'Stok Sistem': item.systemStock,
      'Stok Fisik': item.physicalStock,
      Selisih: item.difference,
      Keterangan: item.notes || '-'
    }));

    exportToExcel(`Stock_Opname_${opname.opnameNumber}`, [
      { sheetName: 'Hasil Opname', data }
    ]);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Calculator className="h-5 w-5 text-blue-600" />
            <span>Stock Opname & Audit Fisik Gudang</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pencocokan stok fisik riil dengan catatan sistem, deteksi selisih otomatis, dan sinkronisasi saldo inventaris.
          </p>
        </div>

        <button
          onClick={handleStartNewOpname}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>Mulai Stock Opname Baru</span>
        </button>
      </div>

      {saveFeedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs ${
            saveFeedback.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {saveFeedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
            )}
            <span>{saveFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveFeedback(null)}
            className="text-current opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* History of Past Stock Opnames */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Riwayat Sesi Stock Opname</h3>

        {(service.stockOpnames || []).map(opname => (
          <div
            key={opname.id}
            className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2.5">
                <span className="font-mono font-bold text-xs text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  {opname.opnameNumber}
                </span>
                <div>
                  <h4 className="font-bold text-sm text-slate-900">{opname.notes || 'Stock Opname Berkala'}</h4>
                  <p className="text-xs text-slate-500">
                    Pelaksana: <strong className="text-slate-800">{opname.performedBy}</strong> • Tanggal: {opname.date}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleExportOpnameExcel(opname)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-green-50 text-green-700 text-xs font-semibold border border-green-200 hover:bg-green-100"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Download Excel</span>
                </button>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => setDeleteTargetOpname(opname)}
                    className="p-1.5 rounded bg-slate-100 text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors"
                    title="Hapus Riwayat Stock Opname (Superadmin)"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Opname Items Summary Table */}
            <div className="overflow-x-auto border border-slate-200 rounded">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase text-[10px]">
                    <th className="py-2 px-3">Kode</th>
                    <th className="py-2 px-3">Nama Barang</th>
                    <th className="py-2 px-3">Stok Sistem</th>
                    <th className="py-2 px-3">Stok Fisik</th>
                    <th className="py-2 px-3">Selisih</th>
                    <th className="py-2 px-3">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {(opname.items || []).map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono text-blue-700 font-bold">{item.itemCode}</td>
                      <td className="py-2 px-3 font-medium text-slate-900">{item.itemName}</td>
                      <td className="py-2 px-3 font-mono text-slate-600">{item.systemStock}</td>
                      <td className="py-2 px-3 font-mono font-bold text-slate-900">{item.physicalStock}</td>
                      <td className="py-2 px-3 font-mono font-bold">
                        {item.difference === 0 ? (
                          <span className="text-green-700">0 (Cocok)</span>
                        ) : item.difference > 0 ? (
                          <span className="text-blue-700">+{item.difference} (Lebih)</span>
                        ) : (
                          <span className="text-red-700">{item.difference} (Kurang)</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-500">{item.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      {/* NEW OPNAME WIZARD MODAL */}
      {showNewOpnameModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-4xl rounded-lg border border-slate-200 bg-white p-5 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Calculator className="h-5 w-5 text-blue-600" />
                  <span>Lembar Hitung Fisik Stock Opname</span>
                </h3>
                <p className="text-xs text-slate-500">Masukkan hasil hitungan fisik riil di gudang.</p>
              </div>
              <button onClick={() => setShowNewOpnameModal(false)} className="text-slate-400 hover:text-slate-600 text-sm">
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-slate-700 font-medium mb-1 text-xs">Catatan Sesi Opname</label>
                <input
                  type="text"
                  value={opnameNotes}
                  onChange={e => setOpnameNotes(e.target.value)}
                  className="w-full px-3 py-1.5 rounded bg-white border border-slate-200 text-slate-900 text-xs focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Items Entry Table */}
              <div className="rounded border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[600px]">
                  <thead className="bg-slate-50 text-slate-600 uppercase font-semibold text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">SKU & Nama Barang</th>
                      <th className="py-2 px-3">Stok Sistem</th>
                      <th className="py-2 px-3">Hasil Hitung Fisik</th>
                      <th className="py-2 px-3">Selisih</th>
                      <th className="py-2 px-3">Alasan / Catatan Selisih</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {opnameItems.map((row, idx) => (
                      <tr key={row.itemId} className="hover:bg-slate-50">
                        <td className="py-2 px-3">
                          <p className="font-semibold text-slate-900">{row.itemName}</p>
                          <span className="font-mono text-[10px] text-blue-600">{row.itemCode}</span>
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-slate-700">
                          {row.systemStock}
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            step="any"
                            value={row.physicalStock}
                            onChange={e => handlePhysicalStockChange(idx, parseFloat(e.target.value) || 0)}
                            className="w-24 px-2 py-1 rounded bg-white border border-slate-200 text-slate-900 font-mono font-bold text-xs focus:outline-none focus:border-blue-500"
                          />
                        </td>
                        <td className="py-2 px-3 font-mono font-bold">
                          {row.difference === 0 ? (
                            <span className="text-green-700">0 Cocok</span>
                          ) : row.difference > 0 ? (
                            <span className="text-blue-700">+{row.difference}</span>
                          ) : (
                            <span className="text-red-700">{row.difference}</span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            placeholder="Alasan jika ada selisih..."
                            value={row.notes}
                            onChange={e => {
                              const next = [...opnameItems];
                              next[idx].notes = e.target.value;
                              setOpnameItems(next);
                            }}
                            className="w-full px-2 py-1 rounded bg-white border border-slate-200 text-slate-800 text-xs focus:outline-none focus:border-blue-500"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                {isSuperAdmin
                  ? 'Pilih opsi simpan dengan atau tanpa update otomatis stok sistem.'
                  : 'Mode Catatan: Hanya Super Admin yang dapat menyesuaikan stok sistem secara otomatis.'}
              </span>

              <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => handleRequestSaveValidation(false)}
                  className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                    isSuperAdmin
                      ? 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      : 'bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs px-4 w-full sm:w-auto'
                  }`}
                >
                  Simpan Catatan Saja
                </button>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => handleRequestSaveValidation(true)}
                    className="flex items-center justify-center gap-1.5 px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors"
                  >
                    <Sliders className="h-3.5 w-3.5 shrink-0" />
                    <span>Simpan & Sesuaikan Stok Sistem Otomatis</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SAVE VALIDATION MODAL */}
      {showNewOpnameModal && pendingSaveMode && (() => {
        const discrepantItems = opnameItems.filter(item => item.difference !== 0);
        const matchedCount = opnameItems.length - discrepantItems.length;
        const missingReasonItems = discrepantItems.filter(item => !item.notes.trim());
        const isAutoAdjust = pendingSaveMode === 'AUTO_ADJUST';

        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white p-5 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-start gap-2.5">
                  <div
                    className={`p-2 rounded-lg border ${
                      validationErrors.length > 0
                        ? 'bg-red-50 border-red-200 text-red-600'
                        : isAutoAdjust
                        ? 'bg-amber-50 border-amber-200 text-amber-600'
                        : 'bg-blue-50 border-blue-200 text-blue-600'
                    }`}
                  >
                    {validationErrors.length > 0 || isAutoAdjust ? (
                      <AlertTriangle className="h-5 w-5" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Validasi Simpan Stock Opname
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isAutoAdjust
                        ? 'Mode: Simpan & Sesuaikan Stok Sistem Otomatis'
                        : 'Mode: Simpan Catatan Saja (Stok Sistem Tidak Berubah)'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingSaveMode(null)}
                  className="text-slate-400 hover:text-slate-600 text-sm"
                >
                  ✕
                </button>
              </div>

              {/* Validation Summary */}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Total Barang</p>
                  <p className="text-base font-bold font-mono text-slate-900">{opnameItems.length}</p>
                </div>
                <div className="rounded border border-green-200 bg-green-50 p-2.5">
                  <p className="text-[10px] font-semibold uppercase text-green-700">Cocok (0)</p>
                  <p className="text-base font-bold font-mono text-green-800">{matchedCount}</p>
                </div>
                <div
                  className={`rounded border p-2.5 ${
                    discrepantItems.length > 0
                      ? 'border-amber-200 bg-amber-50'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <p
                    className={`text-[10px] font-semibold uppercase ${
                      discrepantItems.length > 0 ? 'text-amber-700' : 'text-slate-500'
                    }`}
                  >
                    Ada Selisih
                  </p>
                  <p
                    className={`text-base font-bold font-mono ${
                      discrepantItems.length > 0 ? 'text-amber-800' : 'text-slate-700'
                    }`}
                  >
                    {discrepantItems.length}
                  </p>
                </div>
              </div>

              {/* Session Notes Preview */}
              <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <span className="text-slate-500">Catatan Sesi: </span>
                <span className="font-semibold text-slate-900">
                  {opnameNotes.trim() || '(Kosong)'}
                </span>
              </div>

              {/* Hard Errors */}
              {validationErrors.length > 0 && (
                <div className="rounded border border-red-200 bg-red-50 p-3 space-y-1">
                  <p className="text-xs font-bold text-red-800 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Validasi Gagal — Perbaiki data berikut:</span>
                  </p>
                  <ul className="list-disc pl-5 text-xs text-red-700 space-y-0.5">
                    {validationErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Discrepancy Preview */}
              {discrepantItems.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">
                      Rincian Barang Berselisih ({discrepantItems.length})
                    </span>
                    {missingReasonItems.length > 0 && (
                      <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                        {missingReasonItems.length} item belum diisi alasan
                      </span>
                    )}
                  </div>
                  <div className="max-h-44 overflow-y-auto rounded border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] font-semibold uppercase text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-1.5 px-2.5">Barang</th>
                          <th className="py-1.5 px-2.5 text-right">Sistem</th>
                          <th className="py-1.5 px-2.5 text-right">Fisik</th>
                          <th className="py-1.5 px-2.5 text-right">Selisih</th>
                          <th className="py-1.5 px-2.5">Alasan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {discrepantItems.map(item => (
                          <tr key={item.itemId}>
                            <td className="py-1.5 px-2.5 font-medium text-slate-900">
                              <div>{item.itemName}</div>
                              <div className="font-mono text-[10px] text-blue-600">{item.itemCode}</div>
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono text-slate-600">
                              {item.systemStock}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono font-bold text-slate-900">
                              {item.physicalStock}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono font-bold">
                              <span className={item.difference > 0 ? 'text-blue-700' : 'text-red-700'}>
                                {item.difference > 0 ? `+${item.difference}` : item.difference}
                              </span>
                            </td>
                            <td className="py-1.5 px-2.5">
                              {item.notes.trim() ? (
                                <span className="text-slate-700">{item.notes}</span>
                              ) : (
                                <span className="text-amber-600 italic">Belum diisi</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {isAutoAdjust && validationErrors.length === 0 && (
                <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <strong>Perhatian:</strong> Stok sistem akan langsung diperbarui mengikuti nilai{' '}
                  <strong>Hasil Hitung Fisik</strong> untuk seluruh barang yang memiliki selisih.
                </div>
              )}

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPendingSaveMode(null)}
                  className="px-3 py-1.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                >
                  Kembali & Periksa
                </button>
                <button
                  type="button"
                  disabled={validationErrors.length > 0}
                  onClick={handleConfirmSaveOpname}
                  className={`px-4 py-1.5 rounded text-xs font-bold text-white shadow-xs transition-colors ${
                    validationErrors.length > 0
                      ? 'bg-slate-300 cursor-not-allowed'
                      : isAutoAdjust
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {isAutoAdjust ? 'Ya, Simpan & Sesuaikan Stok' : 'Ya, Simpan Catatan'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* DELETE STOCK OPNAME CONFIRMATION (SUPERADMIN ONLY) */}
      {isSuperAdmin && deleteTargetOpname && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-red-700">
                <Trash2 className="h-5 w-5" />
                <h3 className="text-sm font-bold text-slate-900">Hapus Riwayat Stock Opname</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTargetOpname(null)}
                className="text-slate-400 hover:text-slate-600 text-sm"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-700">
              Yakin ingin menghapus catatan Stock Opname{' '}
              <strong className="font-mono text-slate-900">{deleteTargetOpname.opnameNumber}</strong>?
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTargetOpname(null)}
                className="px-3 py-1.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    service.deleteStockOpname(deleteTargetOpname.id);
                    setSaveFeedback({
                      type: 'success',
                      message: `Riwayat Stock Opname ${deleteTargetOpname.opnameNumber} berhasil dihapus.`
                    });
                    setDeleteTargetOpname(null);
                  } catch (err: any) {
                    setSaveFeedback({
                      type: 'error',
                      message: err?.message || 'Gagal menghapus Stock Opname.'
                    });
                    setDeleteTargetOpname(null);
                  }
                }}
                className="px-4 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs transition-colors"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
