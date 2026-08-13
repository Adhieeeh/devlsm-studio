import React, { useState } from 'react';


const INITIAL_MEMTABLE = [
  { key: 'user:101', value: 'Adhieeeh', isTombstone: false },
  { key: 'user:102', value: 'Sarah', isTombstone: false }
];

function App() {
 
  const [memTable, setMemTable] = useState(INITIAL_MEMTABLE);
  const [wal, setWal] = useState([
    'SET user:101 = Adhieeeh',
    'SET user:102 = Sarah'
  ]);
  const [level0SSTables, setLevel0SSTables] = useState([]);
  const [level1SSTables, setLevel1SSTables] = useState([]);
  
 
  const [memTableCapacity, setMemTableCapacity] = useState(4);
  const [isCompacting, setIsCompacting] = useState(false);

  
  const [inputKey, setInputKey] = useState('');
  const [inputValue, setInputValue] = useState('');
  const [searchKey, setSearchKey] = useState('');

 
  const [engineLogs, setEngineLogs] = useState([
    ' DevLSM Storage Kernel online. MemTable capacity set to 4 entries.'
  ]);

  
  const flushMemTableToDisk = (currentMemTable) => {
    const timestamp = new Date().toLocaleTimeString();
    const newSSTable = {
      id: `sst-0-${Date.now().toString().slice(-4)}`,
      timestamp,
      data: [...currentMemTable] 
    };

    setLevel0SSTables(prev => [newSSTable, ...prev]);
    setMemTable([]);
    setWal([]);
    setEngineLogs(prev => [
      ` MEMTABLE FLUSH: In-memory capacity reached. Flushed ${currentMemTable.length} sorted keys to Level 0 SSTable [${newSSTable.id}]. WAL truncated.`,
      ...prev
    ]);
  };

 
  const handleSetKey = (e) => {
    e.preventDefault();
    if (!inputKey.trim()) return;

    const key = inputKey.trim().toLowerCase();
    const value = inputValue.trim();

    
    const walEntry = `SET ${key} = ${value}`;
    const updatedWal = [...wal, walEntry];
    setWal(updatedWal);

  
    let updatedMemTable = memTable.filter(item => item.key !== key);
    updatedMemTable.push({ key, value, isTombstone: false });
    updatedMemTable.sort((a, b) => a.key.localeCompare(b.key));

    setEngineLogs(prev => [
      ` WRITE PATH: Appended to WAL ➔ Inserted [${key}] into MemTable (Sorted).`,
      ...prev
    ]);

    
    if (updatedMemTable.length >= memTableCapacity) {
      flushMemTableToDisk(updatedMemTable);
    } else {
      setMemTable(updatedMemTable);
    }

    setInputKey('');
    setInputValue('');
  };

 
  const handleDeleteKey = (e) => {
    e.preventDefault();
    if (!inputKey.trim()) return;

    const key = inputKey.trim().toLowerCase();

    
    const walEntry = `DELETE ${key} (TOMBSTONE)`;
    setWal(prev => [...prev, walEntry]);

    let updatedMemTable = memTable.filter(item => item.key !== key);
    updatedMemTable.push({ key, value: 'DELETED', isTombstone: true });
    updatedMemTable.sort((a, b) => a.key.localeCompare(b.key));

    setEngineLogs(prev => [
      ` TOMBSTONE INSERTED: Marked [${key}] as DELETED in MemTable.`,
      ...prev
    ]);

    if (updatedMemTable.length >= memTableCapacity) {
      flushMemTableToDisk(updatedMemTable);
    } else {
      setMemTable(updatedMemTable);
    }

    setInputKey('');
    setInputValue('');
  };

 
  const handlePointLookup = (e) => {
    e.preventDefault();
    if (!searchKey.trim()) return;

    const key = searchKey.trim().toLowerCase();
    const timestamp = new Date().toLocaleTimeString();

    
    const memMatch = memTable.find(item => item.key === key);
    if (memMatch) {
      if (memMatch.isTombstone) {
        setEngineLogs(prev => [`🔍 [${timestamp}] LOOKUP [${key}]: Found in MemTable ➔ DELETED (Tombstone).`, ...prev]);
      } else {
        setEngineLogs(prev => [`⚡ [${timestamp}] LOOKUP [${key}]: HIT in MemTable ➔ Value: "${memMatch.value}" (0ms RAM)`, ...prev]);
      }
      return;
    }

    
    for (const sstable of level0SSTables) {
      const match = sstable.data.find(item => item.key === key);
      if (match) {
        if (match.isTombstone) {
          setEngineLogs(prev => [` [${timestamp}] LOOKUP [${key}]: Found in L0 SSTable [${sstable.id}] ➔ DELETED (Tombstone).`, ...prev]);
        } else {
          setEngineLogs(prev => [` [${timestamp}] LOOKUP [${key}]: HIT in L0 SSTable [${sstable.id}] ➔ Value: "${match.value}" (Disk L0)`, ...prev]);
        }
        return;
      }
    }

    
    for (const sstable of level1SSTables) {
      const match = sstable.data.find(item => item.key === key);
      if (match) {
        if (match.isTombstone) {
          setEngineLogs(prev => [` [${timestamp}] LOOKUP [${key}]: Found in L1 SSTable [${sstable.id}] ➔ DELETED (Tombstone).`, ...prev]);
        } else {
          setEngineLogs(prev => [` [${timestamp}] LOOKUP [${key}]: HIT in L1 SSTable [${sstable.id}] ➔ Value: "${match.value}" (Disk L1)`, ...prev]);
        }
        return;
      }
    }

    setEngineLogs(prev => [` [${timestamp}] LOOKUP [${key}]: NOT FOUND (404) across MemTable, L0 & L1 disk files.`, ...prev]);
  };

  
  const handleRunCompaction = () => {
    if (level0SSTables.length === 0 || isCompacting) return;

    setIsCompacting(true);
    setEngineLogs(prev => ['🧹 COMPACTION STARTED: Merging & deduplicating L0 SSTables into Level 1...', ...prev]);

    setTimeout(() => {
     
      const allL0Data = level0SSTables.flatMap(sstable => sstable.data);
      
      
      const mergedMap = new Map();
      allL0Data.reverse().forEach(item => { 
        if (!mergedMap.has(item.key)) {
          mergedMap.set(item.key, item);
        }
      });

      
      const compactedData = Array.from(mergedMap.values())
        .filter(item => !item.isTombstone)
        .sort((a, b) => a.key.localeCompare(b.key));

      const newL1SSTable = {
        id: `sst-1-${Date.now().toString().slice(-4)}`,
        timestamp: new Date().toLocaleTimeString(),
        data: compactedData
      };

      setLevel1SSTables(prev => [newL1SSTable, ...prev]);
      setLevel0SSTables([]);
      setIsCompacting(false);
      setEngineLogs(prev => [
        ` COMPACTION COMPLETE: Merged ${allL0Data.length} records into Level 1 SSTable [${newL1SSTable.id}]. Purged tombstones & duplicate keys.`,
        ...prev
      ]);
    }, 1200);
  };

  return (
    <div style={{ maxWidth: '1350px', margin: '30px auto', padding: '0 24px', fontFamily: 'monospace', backgroundColor: '#070a13', color: '#f8fafc', minHeight: '92vh' }}>
      
      
      <header style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #1e293b', paddingBottom: '20px', marginBottom: '30px', gap: '20px' }}>
        <div>
          <h1 style={{ margin: '0', fontSize: '24px', fontWeight: 'bold', color: '#22c55e', letterSpacing: '-0.5px' }}> DevLSM Storage Engine & Compaction Studio</h1>
          <p style={{ margin: '4px 0 0 0', color: '#475569', fontSize: '12px' }}>
            Interactive Log-Structured Merge-Tree: Write-Ahead Logging (WAL), MemTable flushing & L0/L1 SSTable compaction.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <button 
            onClick={handleRunCompaction}
            disabled={level0SSTables.length === 0 || isCompacting}
            style={{ padding: '10px 18px', backgroundColor: level0SSTables.length > 0 ? '#eab308' : '#1e293b', color: level0SSTables.length > 0 ? '#070a13' : '#64748b', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: level0SSTables.length > 0 ? 'pointer' : 'not-allowed', fontSize: '12px' }}
          >
            {isCompacting ? ' Compacting...' : ` Major Compaction (${level0SSTables.length} L0 Files)`}
          </button>
        </div>
      </header>

      
      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr 340px', gap: '25px', marginBottom: '30px' }}>
        
        
        <aside style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          
          <div style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '14px', padding: '20px' }}>
            <h3 style={{ margin: '0 0 15px 0', fontSize: '12px', color: '#64748b', textTransform: 'uppercase' }}>Ingest Write Operation</h3>
            <form style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input type="text" placeholder="Key (e.g. user:103)" value={inputKey} onChange={(e) => setInputKey(e.target.value)} style={{ padding: '8px 12px', backgroundColor: '#070a13', border: '1px solid #1e293b', borderRadius: '6px', color: '#22c55e', fontSize: '12px', boxSizing: 'border-box' }} />
              <input type="text" placeholder="Value (e.g. Developer)" value={inputValue} onChange={(e) => setInputValue(e.target.value)} style={{ padding: '8px 12px', backgroundColor: '#070a13', border: '1px solid #1e293b', borderRadius: '6px', color: '#fff', fontSize: '12px', boxSizing: 'border-box' }} />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={handleSetKey} style={{ flex: 1, padding: '9px', backgroundColor: '#22c55e', color: '#070a13', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}>SET Key 📝</button>
                <button onClick={handleDeleteKey} style={{ flex: 1, padding: '9px', backgroundColor: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}>DELETE 💀</button>
              </div>
            </form>
          </div>

          
          <div style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '14px', padding: '20px', flexGrow: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '12px', color: '#64748b', textTransform: 'uppercase' }}>Disk WAL (Sequential)</h3>
              <span style={{ fontSize: '10px', color: '#eab308' }}>{wal.length} Logged</span>
            </div>
            <div style={{ backgroundColor: '#070a13', border: '1px solid #1e293b', borderRadius: '8px', padding: '12px', height: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {wal.map((log, idx) => (
                <div key={idx} style={{ fontSize: '11px', color: log.includes('DELETE') ? '#ef4444' : '#eab308' }}>
                  {log}
                </div>
              ))}
              {wal.length === 0 && <div style={{ color: '#475569', fontSize: '11px', textAlign: 'center', marginTop: '60px' }}>WAL truncated (MemTable clean)</div>}
            </div>
          </div>

        </aside>

        
        <main style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          
          <section style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '14px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
              <div>
                <span style={{ fontSize: '10px', color: '#22c55e', fontWeight: 'bold', textTransform: 'uppercase' }}>VOLATILE RAM</span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '14px', color: '#fff' }}>Sorted MemTable Buffer</h3>
              </div>
              <span style={{ fontSize: '11px', color: '#22c55e', backgroundColor: 'rgba(34, 197, 94, 0.1)', padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(34, 197, 94, 0.2)' }}>
                Capacity: {memTable.length} / {memTableCapacity}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '10px', minHeight: '80px' }}>
              {memTable.map((item) => (
                <div key={item.key} style={{ backgroundColor: '#070a13', border: `1px solid ${item.isTombstone ? '#ef4444' : '#22c55e'}`, padding: '10px', borderRadius: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '11px', fontWeight: 'bold', color: '#fff' }}>{item.key}</div>
                  <div style={{ fontSize: '10px', color: item.isTombstone ? '#ef4444' : '#94a3b8', marginTop: '4px' }}>
                    {item.isTombstone ? ' TOMBSTONE' : item.value}
                  </div>
                </div>
              ))}
              {memTable.length === 0 && <div style={{ gridColumn: '1 / -1', color: '#475569', fontSize: '12px', textAlign: 'center', padding: '25px 0' }}>MemTable empty. Write keys to fill RAM buffer.</div>}
            </div>
          </section>

          
          <section style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '14px', padding: '20px', flexGrow: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            
            <div>
              <h4 style={{ margin: '0 0 10px 0', fontSize: '11px', color: '#38bdf8', textTransform: 'uppercase' }}>Level 0 SSTable Files (Flushed Disk Data)</h4>
              <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '6px' }}>
                {level0SSTables.map(sst => (
                  <div key={sst.id} style={{ minWidth: '150px', backgroundColor: '#070a13', border: '1px solid #38bdf8', padding: '12px', borderRadius: '8px' }}>
                    <div style={{ fontSize: '10px', color: '#38bdf8', fontWeight: 'bold', marginBottom: '6px' }}>{sst.id}</div>
                    {sst.data.map(item => (
                      <div key={item.key} style={{ fontSize: '10px', color: item.isTombstone ? '#ef4444' : '#cbd5e1' }}>
                        {item.key}: {item.isTombstone ? '💀' : item.value}
                      </div>
                    ))}
                  </div>
                ))}
                {level0SSTables.length === 0 && <div style={{ color: '#475569', fontSize: '11px' }}>No Level 0 SSTable files on disk.</div>}
              </div>
            </div>

           
            <div>
              <h4 style={{ margin: '0 0 10px 0', fontSize: '11px', color: '#a78bfa', textTransform: 'uppercase' }}>Level 1 SSTable Files (Major Compacted & Deduplicated)</h4>
              <div style={{ display: 'flex', gap: '12px', overflowX: 'auto' }}>
                {level1SSTables.map(sst => (
                  <div key={sst.id} style={{ minWidth: '150px', backgroundColor: '#070a13', border: '1px solid #a78bfa', padding: '12px', borderRadius: '8px' }}>
                    <div style={{ fontSize: '10px', color: '#a78bfa', fontWeight: 'bold', marginBottom: '6px' }}>{sst.id}</div>
                    {sst.data.map(item => (
                      <div key={item.key} style={{ fontSize: '10px', color: '#cbd5e1' }}>
                        {item.key}: {item.value}
                      </div>
                    ))}
                  </div>
                ))}
                {level1SSTables.length === 0 && <div style={{ color: '#475569', fontSize: '11px' }}>No Level 1 SSTable files on disk. Run compaction to generate.</div>}
              </div>
            </div>

          </section>

        </main>

        
        <aside style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
         
          <div style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '14px', padding: '20px' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '12px', color: '#64748b', textTransform: 'uppercase' }}>Read Path (Point Lookup)</h3>
            <form onSubmit={handlePointLookup} style={{ display: 'flex', gap: '8px' }}>
              <input type="text" placeholder="Key (e.g. user:101)" value={searchKey} onChange={(e) => setSearchKey(e.target.value)} style={{ flex: 1, padding: '8px 12px', backgroundColor: '#070a13', border: '1px solid #1e293b', borderRadius: '6px', color: '#38bdf8', fontSize: '12px', boxSizing: 'border-box' }} />
              <button type="submit" style={{ padding: '8px 14px', backgroundColor: '#38bdf8', color: '#070a13', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}>GET 🔍</button>
            </form>
          </div>

         
          <div style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '14px', padding: '20px' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '12px', color: '#64748b', textTransform: 'uppercase' }}>MemTable Configuration</h3>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#cbd5e1', marginBottom: '6px' }}>Flush Threshold ({memTableCapacity} Keys)</label>
              <input type="range" min="2" max="8" value={memTableCapacity} onChange={(e) => setMemTableCapacity(Number(e.target.value))} style={{ width: '100%', accentColor: '#22c55e', cursor: 'pointer' }} />
            </div>
          </div>

        </aside>

      </div>


      <footer style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '14px', padding: '20px' }}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: '12px', color: '#64748b', textTransform: 'uppercase' }}>Storage Engine Diagnostic Logs</h3>
        <div style={{ backgroundColor: '#070a13', borderRadius: '8px', padding: '12px', height: '120px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {engineLogs.map((log, idx) => (
            <div key={idx} style={{ fontSize: '11px', color: log.includes('❌') ? '#ef4444' : log.includes('⚡') || log.includes('🎉') ? '#22c55e' : log.includes('💾') ? '#38bdf8' : '#64748b' }}>
              {log}
            </div>
          ))}
        </div>
      </footer>

    </div>
  );
}

export default App;