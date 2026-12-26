import { runExcelBufferSmokeTest, runExcelSmokeTest } from '../smokeTest';

describe('Member B M2 ExcelJS smoke test', () => {
  it('should create and reload an .xlsx buffer preserving "001", fill colour, and frozen row', async () => {
    const res = await runExcelBufferSmokeTest();
    expect(res.ok).toBe(true);
    expect(res.data.byteSize > 0).toBe(true);
    expect(res.data.checks).toEqual({
      rollIsExactString001: true,
      colourPreserved: true,
      frozenHeaderPreserved: true,
    });
  });

  it('should run disk round-trip smoke test and clean up temp file', async () => {
    const store = new Map();
    const deleted = [];
    const fakeIo = {
      async writeCacheTemp(name, bytes) {
        const uri = `cache://${name}`;
        store.set(uri, bytes);
        return { uri, size: bytes.byteLength };
      },
      async readBytes(uri) {
        const bytes = store.get(uri);
        if (!bytes) return { exists: false, size: 0, bytes: new Uint8Array(0) };
        return { exists: true, size: bytes.byteLength, bytes };
      },
      async deleteFile(uri) {
        deleted.push(uri);
        store.delete(uri);
      },
    };

    const res = await runExcelSmokeTest({ io: fakeIo });
    expect(res.ok).toBe(true);
    expect(res.data.checks.diskRoundTrip).toBe(true);
    expect(deleted).toEqual(['cache://exceljs_smoke_test.xlsx']);
  });
});
