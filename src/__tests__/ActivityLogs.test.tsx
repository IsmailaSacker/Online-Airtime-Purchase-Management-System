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
const mockedAxios = axiosInstance as jest.Mocked<typeof axiosInstance>;

// Mock data
const mockActivityLogs = {
  success: true,
  data: [
    {
      id: "1",
      created_at: "2023-01-01T12:00:00Z",
      user_type: "admin",
      user_phone: "123-456-7890",
      user_role: "admin",
      action: "login",
      activity_category: "auth",
      risk_level: "low",
      is_suspicious: false,
      response_status: 200,
      ip_address: "192.168.1.1",
    },
    {
      id: "2",
      created_at: "2023-01-01T13:00:00Z",
      user_type: "customer",
      user_phone: "987-654-3210",
      user_role: "customer",
      action: "purchase",
      activity_category: "purchase",
      risk_level: "medium",
      is_suspicious: true,
      response_status: 200,
      ip_address: "192.168.1.2",
    },
  ],
  total: 25,
  pagination: {
    page: 1,
    limit: 10,
    total: 25,
    totalPages: 3,
    hasMore: true,
  },
};

const mockSecuritySummary = {
  success: true,
  data: {
    overview: {
      totalActivities: 100,
      totalSuspicious: 5,
      suspiciousRate: "5%",
    },
    categoryBreakdown: {
      auth: { count: 50, suspicious: 2 },
      purchase: { count: 30, suspicious: 2 },
      admin: { count: 20, suspicious: 1 },
    },
  },
};

describe("ActivityLogs Component", () => {
  beforeEach(() => {
    mockedAxios.get.mockClear();
  });

  it("renders activity logs table with data", async () => {
    mockedAxios.get
      .mockResolvedValueOnce(mockActivityLogs) // activities
      .mockResolvedValueOnce(mockSecuritySummary); // security summary

    render(<ActivityLogs />);

    // Wait for data to load
    await waitFor(() => {
      expect(screen.getByText("admin")).toBeInTheDocument();
      expect(screen.getByText("customer")).toBeInTheDocument();
      expect(screen.getByText("login")).toBeInTheDocument();
      expect(screen.getByText("purchase")).toBeInTheDocument();
    });

    expect(mockedAxios.get).toHaveBeenCalledTimes(2);
  });

  it("displays pagination information correctly", async () => {
    mockedAxios.get
      .mockResolvedValueOnce(mockActivityLogs)
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      expect(
        screen.getByText("Page 1 of 3 (25 total records)")
      ).toBeInTheDocument();
    });
  });

  it("disables Previous button on first page", async () => {
    mockedAxios.get
      .mockResolvedValueOnce(mockActivityLogs)
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      const prevButton = screen.getByText("← Previous");
      expect(prevButton).toBeDisabled();
    });
  });

  it("enables Next button when there are more pages", async () => {
    mockedAxios.get
      .mockResolvedValueOnce(mockActivityLogs)
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      const nextButton = screen.getByText("Next →");
      expect(nextButton).not.toBeDisabled();
    });
  });

  it("handles filter changes with search button", async () => {
    mockedAxios.get
      .mockResolvedValueOnce(mockActivityLogs)
      .mockResolvedValueOnce(mockSecuritySummary)
      .mockResolvedValueOnce({ ...mockActivityLogs, data: [] }); // filtered result

    render(<ActivityLogs />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("admin")).toBeInTheDocument();
    });

    // Change user type filter
    const userTypeSelect = screen.getByDisplayValue("All User Types");
    fireEvent.change(userTypeSelect, { target: { value: "admin" } });

    // Click search button
    const searchButton = screen.getByText("🔍 Search");
    fireEvent.click(searchButton);

    await waitFor(() => {
      // Should make new API call with filter
      expect(mockedAxios.get).toHaveBeenCalledWith(
        expect.stringContaining("userType=admin")
      );
    });
  });

  it("clears filters when Clear button is clicked", async () => {
    mockedAxios.get
      .mockResolvedValueOnce(mockActivityLogs)
      .mockResolvedValueOnce(mockSecuritySummary)
      .mockResolvedValueOnce(mockActivityLogs); // cleared result

    render(<ActivityLogs />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("admin")).toBeInTheDocument();
    });

    // Set filters
    const userTypeSelect = screen.getByDisplayValue("All User Types");
    fireEvent.change(userTypeSelect, { target: { value: "admin" } });

    const riskLevelSelect = screen.getByDisplayValue("All Risk Levels");
    fireEvent.change(riskLevelSelect, { target: { value: "high" } });

    // Click clear button
    const clearButton = screen.getByText("🗑️ Clear Filters");
    fireEvent.click(clearButton);

    // Check that filters are reset
    expect(userTypeSelect).toHaveValue("");
    expect(riskLevelSelect).toHaveValue("");

    await waitFor(() => {
      expect(mockedAxios.get).toHaveBeenLastCalledWith(
        expect.not.stringContaining("userType=admin")
      );
    });
  });

  it("handles pagination correctly", async () => {
    mockedAxios.get
      .mockResolvedValueOnce(mockActivityLogs)
      .mockResolvedValueOnce(mockSecuritySummary)
      .mockResolvedValueOnce({
        ...mockActivityLogs,
        pagination: { ...mockActivityLogs.pagination, page: 2 },
      }); // next page

    render(<ActivityLogs />);

    // Wait for initial load
    await waitFor(() => {
      expect(
        screen.getByText("Page 1 of 3 (25 total records)")
      ).toBeInTheDocument();
    });

    // Click next button
    const nextButton = screen.getByText("Next →");
    fireEvent.click(nextButton);

    await waitFor(() => {
      expect(mockedAxios.get).toHaveBeenLastCalledWith(
        expect.stringContaining("page=2")
      );
    });
  });

  it("exports logs when export button is clicked", async () => {
    // Mock URL.createObjectURL and revokeObjectURL
    global.URL.createObjectURL = jest.fn(() => "mock-url");
    global.URL.revokeObjectURL = jest.fn();

    mockedAxios.get
      .mockResolvedValueOnce(mockActivityLogs)
      .mockResolvedValueOnce(mockSecuritySummary)
      .mockResolvedValueOnce({
        ...mockActivityLogs,
        data: mockActivityLogs.data,
      }); // export data

    render(<ActivityLogs />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("admin")).toBeInTheDocument();
    });

    // Click export button
    const exportButton = screen.getByText("📥 Export CSV");
    fireEvent.click(exportButton);

    await waitFor(() => {
      expect(mockedAxios.get).toHaveBeenLastCalledWith(
        expect.stringContaining("limit=1000")
      );
    });

    expect(global.URL.createObjectURL).toHaveBeenCalled();
  });

  it("displays error message when API fails", async () => {
    mockedAxios.get
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      expect(
        screen.getByText("Failed to fetch activity logs")
      ).toBeInTheDocument();
    });
  });

  it("displays loading state while fetching data", () => {
    // Mock a pending promise
    mockedAxios.get.mockImplementation(() => new Promise(() => {}));

    render(<ActivityLogs />);

    expect(screen.getByText("🔄 Loading activity logs...")).toBeInTheDocument();
  });

  it("displays security summary when available", async () => {
    mockedAxios.get
      .mockResolvedValueOnce(mockActivityLogs)
      .mockResolvedValueOnce(mockSecuritySummary);

    render(<ActivityLogs />);

    await waitFor(() => {
      expect(
        screen.getByText("📊 Security Overview (Last 7 Days)")
      ).toBeInTheDocument();
      expect(screen.getByText("100")).toBeInTheDocument(); // total activities
      expect(screen.getByText("5")).toBeInTheDocument(); // suspicious activities
      expect(screen.getByText("(5%)")).toBeInTheDocument(); // suspicious rate
    });
  });
});

export {};
