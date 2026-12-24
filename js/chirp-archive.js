// ZIP Store: MP3 уже сжаты. В памяти JS держим текущий MP3 и каталог,
// передавая готовые части браузеру в виде Blob.
(() => {
  'use strict';
  const table = Uint32Array.from({length:256}, (_, n) => {
    for (let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
    return n;
  });

  function checksum(data) {
    let crc = -1;
    for (let i = 0; i < data.length; i++) crc = table[(crc ^ data[i]) & 255] ^ (crc >>> 8);
    return ~crc;
  }

  function record(length, signature) {
    const view = new DataView(new ArrayBuffer(length));
    view.setUint32(0, signature, true);
    return view;
  }

  window.chirpArchive = function (db, progress = () => {}) {
    const encoder = new TextEncoder();
    const parts = [], directory = [], index = [];
    let offset = 0, directorySize = 0;
    function append(name, data) {
      const path = encoder.encode(name);
      const local = record(30, 0x04034b50);
      local.setUint16(4, 20, true);
      local.setUint16(12, 33, true); // 1980-01-01
      local.setUint32(14, checksum(data), true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, path.length, true);
      const entry = record(46, 0x02014b50);
      entry.setUint16(4, 20, true);
      new Uint8Array(entry.buffer, 6, 26).set(new Uint8Array(local.buffer, 4));
      entry.setUint32(42, offset, true);
      const file = new Blob([local, path, data]);
      offset += file.size;
      directorySize += 46 + path.length;
      if (offset + directorySize >= 0xffffffff || directory.length >= 65534) throw new Error('ZIP32');
      parts.push(file);
      directory.push(new Blob([entry, path]));
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction('mp3');
      const request = tx.objectStore('mp3').openCursor();
      tx.onabort = () => reject(tx.error);
      request.onsuccess = () => {
        const row = request.result;
        if (!row) return;
        try {
          const [language, voice, text] = JSON.parse(row.key);
          const file = String(index.length + 1).padStart(6, '0') + '.mp3';
          append(file, new Uint8Array(row.value));
          index.push({file, language, voice, text});
          if (index.length % 25 === 0) progress(index.length);
          row.continue();
        } catch (error) { reject(error); tx.abort(); }
      };
      tx.oncomplete = () => {
        if (!index.length) return resolve(null);
        try {
          append('index.json', encoder.encode(JSON.stringify(index, null, 2)));
          const end = record(22, 0x06054b50);
          end.setUint16(8, directory.length, true);
          end.setUint16(10, directory.length, true);
          end.setUint32(12, directorySize, true);
          end.setUint32(16, offset, true);
          resolve(new Blob(parts.concat(directory, end), {type:'application/zip'}));
        } catch (error) { reject(error); }
      };
    });
  };
})();
