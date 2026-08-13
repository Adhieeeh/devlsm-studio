#  DevLSM — Interactive Storage Engine, WAL & SSTable Compaction Studio (React)
------------------------------------------------------------------------------------

DevLSM is an interactive database storage engine and Log-Structured Merge-Tree (LSM-Tree) simulator built with React. It models the core write/read paths powering high-throughput databases (RocksDB, LevelDB, Apache Cassandra): Write-Ahead Logging (WAL), volatile sorted MemTables, automatic Level 0 SSTable flushing, tombstone deletions, and major merge-sort level compactions.

##  Technical Architecture Overview
----------------------------------------------------------------------------------

*  **Write-Ahead Logging (WAL):** Appends sequential transaction logs to disk prior to RAM mutation for crash durability.
*  **In-Memory MemTable & Disk Flushing:** Maintains an in-RAM sorted key-value buffer, automatically flushing immutable Level 0 SSTable disk files upon reaching capacity thresholds.
*  **Major Level Compaction:** Merge-sorts Level 0 SSTable files into consolidated Level 1 files, purging tombstone markers and deduplicating key updates.
*  **Multi-Tier Point Lookups:** Visualizes point read execution paths (`MemTable` ➔ `L0 SSTables` ➔ `L1 SSTables`).

## Preview
----------------------------------------------------------------------------------

![](devl.png)

--------------------------------------------------------------------------------
