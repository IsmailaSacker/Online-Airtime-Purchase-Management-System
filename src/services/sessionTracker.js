// Session tracking service for analytics
class SessionTrackingService {
  constructor() {
    this.sessionId = null;
    this.sessionStartTime = null;
    this.isTracking = false;
    this.heartbeatInterval = null;
  }

  // Start a new session
  startSession(userId, userRole = "customer") {
    if (this.isTracking) {
      this.endSession();
    }

    this.sessionId = this.generateSessionId();
    this.sessionStartTime = new Date();
    this.isTracking = true;

    // Record session start
    this.trackEvent("session_start", {
      user_id: userId,
      user_role: userRole,
      session_start: this.sessionStartTime.toISOString(),
      browser_info: this.getBrowserInfo(),
      screen_info: this.getScreenInfo(),
    });

    // Start heartbeat to track active time
    this.startHeartbeat(userId);

    console.log(
      `[SessionTracking] Started session: ${this.sessionId} for user ${userId}`
    );
  }

  // End current session
  endSession() {
    if (!this.isTracking || !this.sessionId) return;

    const sessionDuration = Math.floor(
      (new Date() - this.sessionStartTime) / 1000
    );

    // Record session end
    this.trackEvent("session_end", {
      session_duration_seconds: sessionDuration,
      session_end: new Date().toISOString(),
    });

    // Cleanup
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }

    console.log(
      `[SessionTracking] Ended session: ${this.sessionId}, duration: ${sessionDuration}s`
    );

    this.sessionId = null;
    this.sessionStartTime = null;
    this.isTracking = false;
  }

  // Track specific events (page views, actions, etc.)
  trackEvent(eventType, eventData = {}) {
    if (!this.isTracking || !this.sessionId) return;

    const payload = {
      session_id: this.sessionId,
      event_type: eventType,
      event_data: JSON.stringify({
        ...eventData,
        timestamp: new Date().toISOString(),
        page_url: window.location.pathname,
        page_title: document.title,
      }),
    };

    // Send to server (non-blocking)
    this.sendTrackingData(payload);
  }

  // Track page navigation
  trackPageView(pageName) {
    this.trackEvent("page_view", {
      page_name: pageName,
      referrer: document.referrer,
    });
  }

  // Track user actions
  trackUserAction(action, details = {}) {
    this.trackEvent("user_action", {
      action: action,
      details: details,
    });
  }

  // Track package purchases
  trackPurchase(packageId, packageName, amount) {
    this.trackEvent("purchase", {
      package_id: packageId,
      package_name: packageName,
      amount: amount,
    });
  }

  // Private methods
  generateSessionId() {
    return "sess_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
  }

  startHeartbeat(userId) {
    // Send heartbeat every 30 seconds to track active time
    this.heartbeatInterval = setInterval(() => {
      if (this.isTracking && document.visibilityState === "visible") {
        this.trackEvent("heartbeat", {
          user_id: userId,
          active_time_seconds: Math.floor(
            (new Date() - this.sessionStartTime) / 1000
          ),
        });
      }
    }, 30000);
  }

  getBrowserInfo() {
    return {
      user_agent: navigator.userAgent,
      language: navigator.language,
      platform: navigator.platform,
      online: navigator.onLine,
    };
  }

  getScreenInfo() {
    return {
      screen_width: window.screen.width,
      screen_height: window.screen.height,
      viewport_width: window.innerWidth,
      viewport_height: window.innerHeight,
    };
  }

  async sendTrackingData(payload) {
    try {
      // Import axios dynamically to use the configured instance
      const axiosInstance = (await import("../api/axiosInstance")).default;
      await axiosInstance.post("/admin/analytics/track-session", payload);
    } catch (error) {
      // Silent fail for analytics - don't interrupt user experience
      console.warn("[SessionTracking] Failed to send tracking data:", error);
    }
  }

  // Public methods for external use
  getCurrentSessionId() {
    return this.sessionId;
  }

  getSessionDuration() {
    if (!this.sessionStartTime) return 0;
    return Math.floor((new Date() - this.sessionStartTime) / 1000);
  }

  isSessionActive() {
    return this.isTracking;
  }
}

// Create singleton instance
const sessionTracker = new SessionTrackingService();

// Auto-handle page visibility changes
document.addEventListener("visibilitychange", () => {
  if (sessionTracker.isSessionActive()) {
    if (document.visibilityState === "hidden") {
      sessionTracker.trackEvent("page_blur");
    } else {
      sessionTracker.trackEvent("page_focus");
    }
  }
});

// Auto-handle page unload (session end)
window.addEventListener("beforeunload", () => {
  sessionTracker.endSession();
});

export default sessionTracker;
