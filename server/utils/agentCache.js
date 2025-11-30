/**
 * Simple in-memory cache for agent data
 * Reduces database load for frequently accessed agent lists
 */

class AgentCache {
  constructor() {
    this.cache = new Map();
    this.cacheTTL = 5 * 60 * 1000; // 5 minutes
    this.maxSize = 100; // Maximum cache entries
  }

  /**
   * Generate cache key from query parameters
   */
  generateKey(filters) {
    const { status, search, limit, offset } = filters;
    return `agents:${status || "all"}:${search || ""}:${limit}:${offset}`;
  }

  /**
   * Get cached data if valid
   */
  get(filters) {
    const key = this.generateKey(filters);
    const cached = this.cache.get(key);

    if (cached && Date.now() - cached.timestamp < this.cacheTTL) {
      console.log(`📦 Cache HIT for key: ${key}`);
      return cached.data;
    }

    if (cached) {
      console.log(`🕐 Cache EXPIRED for key: ${key}`);
      this.cache.delete(key);
    } else {
      console.log(`❌ Cache MISS for key: ${key}`);
    }

    return null;
  }

  /**
   * Set cache data
   */
  set(filters, data) {
    const key = this.generateKey(filters);

    // Remove oldest entries if cache is full
    if (this.cache.size >= this.maxSize) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
      console.log(`🗑️ Evicted oldest cache entry: ${oldestKey}`);
    }

    this.cache.set(key, {
      data,
      timestamp: Date.now(),
    });

    console.log(`💾 Cached data for key: ${key} (size: ${this.cache.size})`);
  }

  /**
   * Clear all cache entries
   */
  clear() {
    const size = this.cache.size;
    this.cache.clear();
    console.log(`🧹 Cleared ${size} cache entries`);
  }

  /**
   * Clear cache entries for specific filters (e.g., after agent modification)
   */
  clearRelated(agentId = null) {
    let cleared = 0;
    for (const key of this.cache.keys()) {
      // Clear all agent-related cache entries when an agent is modified
      if (key.startsWith("agents:")) {
        this.cache.delete(key);
        cleared++;
      }
    }
    console.log(`🔄 Cleared ${cleared} agent-related cache entries`);
  }

  /**
   * Get cache statistics
   */
  getStats() {
    return {
      size: this.cache.size,
      maxSize: this.maxSize,
      ttlMs: this.cacheTTL,
    };
  }
}

// Export singleton instance
module.exports = new AgentCache();
