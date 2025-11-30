/**
 * Unit Tests for ActivityLogs Component
 * Tests pagination, filtering, and search functionality
 */

import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ActivityLogs from "../components/Admin/ActivityLogs";
import axiosInstance from "../api/axiosInstance";

// Mock axiosInstance
jest.mock("../api/axiosInstance");

// Mock data
const mockLogs = {
  success: true,
  data: [
    {
      id: "1",
      user_id: "user1",
      user_name: "John Doe",
      action: "login",
      ip_address: "192.168.1.1",
      created_at: "2023-01-15T10:30:00Z",
      activity_category: "auth",
      request_method: "POST",
      request_url: "/api/auth/login",
      response_message: "Login successful",
      user_agent: "Mozilla/5.0 Chrome/91.0",
    },
    {
      id: "2",
      user_id: "user2",
      user_name: "Jane Smith",
      action: "purchase",
      ip_address: "192.168.1.2",
      created_at: "2023-01-15T11:00:00Z",
      activity_category: "transaction",
      request_method: "POST",
      request_url: "/api/purchase",
      response_message: "Purchase completed",
      user_agent: "Mozilla/5.0 Safari/14.0",
    },
  ],
  pagination: {
    total: 150,
    limit: 20,
    offset: 0,
    totalPages: 8,
  },
};

const mockSecuritySummary = {
  success: true,
  data: {
    failed_logins_last_24h: 5,
    unique_ips_last_24h: 45,
    suspicious_activities_last_24h: 2,
    admin_actions_last_24h: 12,
  },
};

describe("ActivityLogs Component", () => {
  beforeEach(() => {
    axiosInstance.get.mockClear();
  });

  it("renders activity logs table with data", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs) // activity logs
      .mockResolvedValueOnce(mockSecuritySummary); // security summary

    render(<ActivityLogs />);

    await waitFor(() => {
      expect(screen.getByText("John Doe")).toBeInTheDocument();
      expect(screen.getByText("Jane Smith")).toBeInTheDocument();
      expect(screen.getByText("login")).toBeInTheDocument();
      expect(screen.getByText("purchase")).toBeInTheDocument();
    });

    expect(axiosInstance.get).toHaveBeenCalledTimes(2);
  });

  it("displays pagination information correctly", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs)
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      expect(
        screen.getByText("Page 1 of 8 (150 total records)")
      ).toBeInTheDocument();
    });
  });

  it("displays security summary correctly", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs)
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      expect(screen.getByText("5")).toBeInTheDocument(); // failed logins
      expect(screen.getByText("45")).toBeInTheDocument(); // unique IPs
      expect(screen.getByText("2")).toBeInTheDocument(); // suspicious activities
      expect(screen.getByText("12")).toBeInTheDocument(); // admin actions
    });
  });

  it("handles search functionality", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs) // initial load
      .mockResolvedValueOnce(mockSecuritySummary) // initial security summary
      .mockResolvedValueOnce({
        // search results
        ...mockLogs,
        data: [mockLogs.data[0]], // only John's activity
        pagination: { ...mockLogs.pagination, total: 1 },
      })
      .mockResolvedValueOnce(mockSecuritySummary); // security summary after search

    render(<ActivityLogs />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("John Doe")).toBeInTheDocument();
    });

    // Enter search term
    const searchInput = screen.getByPlaceholderText(
      "Search by user name, action, IP..."
    );
    fireEvent.change(searchInput, { target: { value: "John" } });

    // Click search button
    const searchButton = screen.getByText("🔍 Search");
    fireEvent.click(searchButton);

    await waitFor(() => {
      expect(axiosInstance.get).toHaveBeenCalledWith(
        expect.stringContaining("search=John")
      );
    });
  });

  it("handles activity category filter", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs) // initial load
      .mockResolvedValueOnce(mockSecuritySummary) // initial security summary
      .mockResolvedValueOnce({
        // filtered results
        ...mockLogs,
        data: [mockLogs.data[0]], // only auth activities
        pagination: { ...mockLogs.pagination, total: 1 },
      })
      .mockResolvedValueOnce(mockSecuritySummary); // security summary after filter

    render(<ActivityLogs />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("John Doe")).toBeInTheDocument();
    });

    // Change category filter
    const categorySelect = screen.getByDisplayValue("All Categories");
    fireEvent.change(categorySelect, { target: { value: "auth" } });

    // Click search button
    const searchButton = screen.getByText("🔍 Search");
    fireEvent.click(searchButton);

    await waitFor(() => {
      expect(axiosInstance.get).toHaveBeenCalledWith(
        expect.stringContaining("activity_category=auth")
      );
    });
  });

  it("handles date range filter", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs) // initial load
      .mockResolvedValueOnce(mockSecuritySummary) // initial security summary
      .mockResolvedValueOnce(mockLogs) // filtered results
      .mockResolvedValueOnce(mockSecuritySummary); // security summary after filter

    render(<ActivityLogs />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("John Doe")).toBeInTheDocument();
    });

    // Set date range
    const startDateInput = screen.getByLabelText("Start Date:");
    const endDateInput = screen.getByLabelText("End Date:");

    fireEvent.change(startDateInput, { target: { value: "2023-01-15" } });
    fireEvent.change(endDateInput, { target: { value: "2023-01-15" } });

    // Click search button
    const searchButton = screen.getByText("🔍 Search");
    fireEvent.click(searchButton);

    await waitFor(() => {
      expect(axiosInstance.get).toHaveBeenCalledWith(
        expect.stringContaining("start_date=2023-01-15")
      );
      expect(axiosInstance.get).toHaveBeenCalledWith(
        expect.stringContaining("end_date=2023-01-15")
      );
    });
  });

  it("clears filters when Clear button is clicked", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs) // initial load
      .mockResolvedValueOnce(mockSecuritySummary) // initial security summary
      .mockResolvedValueOnce(mockLogs) // cleared results
      .mockResolvedValueOnce(mockSecuritySummary); // security summary after clear

    render(<ActivityLogs />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("John Doe")).toBeInTheDocument();
    });

    // Set filters
    const categorySelect = screen.getByDisplayValue("All Categories");
    fireEvent.change(categorySelect, { target: { value: "auth" } });

    const searchInput = screen.getByPlaceholderText(
      "Search by user name, action, IP..."
    );
    fireEvent.change(searchInput, { target: { value: "John" } });

    const startDateInput = screen.getByLabelText("Start Date:");
    fireEvent.change(startDateInput, { target: { value: "2023-01-15" } });

    // Click clear button
    const clearButton = screen.getByText("🗑️ Clear");
    fireEvent.click(clearButton);

    // Check that filters are reset
    expect(categorySelect).toHaveValue("all");
    expect(searchInput).toHaveValue("");
    expect(startDateInput).toHaveValue("");

    await waitFor(() => {
      expect(axiosInstance.get).toHaveBeenLastCalledWith(
        expect.not.stringContaining("activity_category=auth")
      );
    });
  });

  it("handles pagination correctly", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs) // initial load
      .mockResolvedValueOnce(mockSecuritySummary) // initial security summary
      .mockResolvedValueOnce({
        // next page
        ...mockLogs,
        data: [], // different data for page 2
        pagination: { ...mockLogs.pagination, offset: 20 },
      })
      .mockResolvedValueOnce(mockSecuritySummary); // security summary after pagination

    render(<ActivityLogs />);

    // Wait for initial load
    await waitFor(() => {
      expect(
        screen.getByText("Page 1 of 8 (150 total records)")
      ).toBeInTheDocument();
    });

    // Click next button
    const nextButton = screen.getByText("Next →");
    fireEvent.click(nextButton);

    await waitFor(() => {
      expect(axiosInstance.get).toHaveBeenCalledWith(
        expect.stringContaining("offset=20")
      );
    });
  });

  it("exports data to CSV when Export CSV is clicked", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs) // initial load
      .mockResolvedValueOnce(mockSecuritySummary) // security summary
      .mockResolvedValueOnce({
        // export data
        success: true,
        data: mockLogs.data,
      });

    // Mock URL.createObjectURL and document.createElement
    global.URL.createObjectURL = jest.fn(() => "blob:mock-url");
    global.URL.revokeObjectURL = jest.fn();

    const mockLink = {
      href: "",
      download: "",
      click: jest.fn(),
    };
    jest.spyOn(document, "createElement").mockReturnValue(mockLink);

    render(<ActivityLogs />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("John Doe")).toBeInTheDocument();
    });

    // Click export button
    const exportButton = screen.getByText("� Export CSV");
    fireEvent.click(exportButton);

    await waitFor(() => {
      expect(axiosInstance.get).toHaveBeenCalledWith("/activity-logs/export");
      expect(mockLink.click).toHaveBeenCalled();
    });
  });

  it("handles API error gracefully", async () => {
    axiosInstance.get.mockRejectedValueOnce(new Error("Network error"));

    render(<ActivityLogs />);

    await waitFor(() => {
      expect(
        screen.getByText("Failed to fetch activity logs")
      ).toBeInTheDocument();
    });
  });

  it("displays loading state while fetching data", () => {
    // Mock a pending promise
    axiosInstance.get.mockImplementation(() => new Promise(() => {}));

    render(<ActivityLogs />);

    expect(screen.getByText("Loading activity logs...")).toBeInTheDocument();
  });

  it("disables Previous button on first page", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs)
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      const prevButton = screen.getByText("← Previous");
      expect(prevButton).toBeDisabled();
    });
  });

  it("enables Next button when there are more pages", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs)
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      const nextButton = screen.getByText("Next →");
      expect(nextButton).not.toBeDisabled();
    });
  });

  it("disables search button when no filters are applied", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs)
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      const searchButton = screen.getByText("🔍 Search");
      expect(searchButton).toBeDisabled();
    });
  });

  it("enables search button when filters are applied", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs)
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      expect(screen.getByText("John Doe")).toBeInTheDocument();
    });

    // Set a filter
    const searchInput = screen.getByPlaceholderText(
      "Search by user name, action, IP..."
    );
    fireEvent.change(searchInput, { target: { value: "John" } });

    const searchButton = screen.getByText("🔍 Search");
    expect(searchButton).not.toBeDisabled();
  });

  it("formats dates correctly in table", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockLogs)
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      // Should format ISO date to readable format
      expect(screen.getByText(/2023-01-15 10:30:00/)).toBeInTheDocument();
      expect(screen.getByText(/2023-01-15 11:00:00/)).toBeInTheDocument();
    });
  });
});

export {};
