/**
 * Unit Tests for AgentManagement Component
 * Tests pagination, filtering, and search functionality
 */

import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import AgentManagement from "../components/Admin/AgentManagement";
import axiosInstance from "../api/axiosInstance";

// Mock axiosInstance
jest.mock("../api/axiosInstance");

// Mock data
const mockAgents = {
  success: true,
  data: [
    {
      id: "1",
      name: "John Agent",
      email: "john@example.com",
      phone: "123-456-7890",
      status: "active",
      created_at: "2023-01-01T12:00:00Z",
      last_login: "2023-01-15T10:00:00Z",
      login_count: 25,
    },
    {
      id: "2",
      name: "Jane Agent",
      email: "jane@example.com",
      phone: "987-654-3210",
      status: "suspended",
      created_at: "2023-01-02T12:00:00Z",
      last_login: "2023-01-14T09:00:00Z",
      login_count: 15,
    },
  ],
  pagination: {
    total: 50,
    limit: 20,
    offset: 0,
    totalPages: 3,
  },
};

describe("AgentManagement Component", () => {
  beforeEach(() => {
    axiosInstance.get.mockClear();
    axiosInstance.post.mockClear();
    axiosInstance.put.mockClear();
    axiosInstance.delete.mockClear();
  });

  it("renders agent management table with data", async () => {
    axiosInstance.get.mockResolvedValueOnce(mockAgents);

    render(<AgentManagement />);

    await waitFor(() => {
      expect(screen.getByText("John Agent")).toBeInTheDocument();
      expect(screen.getByText("Jane Agent")).toBeInTheDocument();
      expect(screen.getByText("john@example.com")).toBeInTheDocument();
      expect(screen.getByText("jane@example.com")).toBeInTheDocument();
    });

    expect(axiosInstance.get).toHaveBeenCalledTimes(1);
  });

  it("displays pagination information correctly", async () => {
    axiosInstance.get.mockResolvedValueOnce(mockAgents);

    render(<AgentManagement />);

    await waitFor(() => {
      expect(
        screen.getByText("Page 1 of 3 (50 total agents)")
      ).toBeInTheDocument();
    });
  });

  it("handles search functionality", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockAgents) // initial load
      .mockResolvedValueOnce({
        // search results
        ...mockAgents,
        data: [mockAgents.data[0]], // only John Agent
        pagination: { ...mockAgents.pagination, total: 1 },
      });

    render(<AgentManagement />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("John Agent")).toBeInTheDocument();
    });

    // Enter search term
    const searchInput = screen.getByPlaceholderText(
      "Search by name, email, or phone..."
    );
    fireEvent.change(searchInput, { target: { value: "John" } });

    // Click search button
    const searchButton = screen.getByText("🔍 Search");
    fireEvent.click(searchButton);

    await waitFor(() => {
      expect(axiosInstance.get).toHaveBeenLastCalledWith(
        expect.stringContaining("search=John")
      );
    });
  });

  it("handles status filter", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockAgents) // initial load
      .mockResolvedValueOnce({
        // filtered results
        ...mockAgents,
        data: [mockAgents.data[0]], // only active agents
        pagination: { ...mockAgents.pagination, total: 1 },
      });

    render(<AgentManagement />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("John Agent")).toBeInTheDocument();
    });

    // Change status filter
    const statusSelect = screen.getByDisplayValue("All Statuses");
    fireEvent.change(statusSelect, { target: { value: "active" } });

    // Click search button
    const searchButton = screen.getByText("🔍 Search");
    fireEvent.click(searchButton);

    await waitFor(() => {
      expect(axiosInstance.get).toHaveBeenLastCalledWith(
        expect.stringContaining("status=active")
      );
    });
  });

  it("clears filters when Clear button is clicked", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockAgents) // initial load
      .mockResolvedValueOnce(mockAgents); // cleared results

    render(<AgentManagement />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("John Agent")).toBeInTheDocument();
    });

    // Set filters
    const statusSelect = screen.getByDisplayValue("All Statuses");
    fireEvent.change(statusSelect, { target: { value: "active" } });

    const searchInput = screen.getByPlaceholderText(
      "Search by name, email, or phone..."
    );
    fireEvent.change(searchInput, { target: { value: "John" } });

    // Click clear button
    const clearButton = screen.getByText("🗑️ Clear");
    fireEvent.click(clearButton);

    // Check that filters are reset
    expect(statusSelect).toHaveValue("all");
    expect(searchInput).toHaveValue("");

    await waitFor(() => {
      expect(axiosInstance.get).toHaveBeenLastCalledWith(
        expect.not.stringContaining("status=active")
      );
    });
  });

  it("handles pagination correctly", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockAgents) // initial load
      .mockResolvedValueOnce({
        // next page
        ...mockAgents,
        data: [], // different data for page 2
        pagination: { ...mockAgents.pagination, offset: 20 },
      });

    render(<AgentManagement />);

    // Wait for initial load
    await waitFor(() => {
      expect(
        screen.getByText("Page 1 of 3 (50 total agents)")
      ).toBeInTheDocument();
    });

    // Click next button
    const nextButton = screen.getByText("Next →");
    fireEvent.click(nextButton);

    await waitFor(() => {
      expect(axiosInstance.get).toHaveBeenLastCalledWith(
        expect.stringContaining("offset=20")
      );
    });
  });

  it("opens create agent modal when Create New Agent is clicked", async () => {
    axiosInstance.get.mockResolvedValueOnce(mockAgents);

    render(<AgentManagement />);

    const createButton = screen.getByText("Create New Agent");
    fireEvent.click(createButton);

    expect(screen.getByText("Create New Agent")).toBeInTheDocument();
    expect(screen.getByLabelText("Name:")).toBeInTheDocument();
    expect(screen.getByLabelText("Email:")).toBeInTheDocument();
    expect(screen.getByLabelText("Phone:")).toBeInTheDocument();
    expect(screen.getByLabelText("Password:")).toBeInTheDocument();
  });

  it("creates new agent when form is submitted", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockAgents) // initial load
      .mockResolvedValueOnce(mockAgents); // refresh after create

    axiosInstance.post.mockResolvedValueOnce({
      data: { success: true, message: "Agent created successfully" },
    });

    // Mock window.alert
    global.alert = jest.fn();

    render(<AgentManagement />);

    // Open create modal
    const createButton = screen.getByText("Create New Agent");
    fireEvent.click(createButton);

    // Fill form
    fireEvent.change(screen.getByLabelText("Name:"), {
      target: { value: "New Agent" },
    });
    fireEvent.change(screen.getByLabelText("Email:"), {
      target: { value: "new@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Phone:"), {
      target: { value: "555-1234" },
    });
    fireEvent.change(screen.getByLabelText("Password:"), {
      target: { value: "password123" },
    });

    // Submit form
    const submitButton = screen.getByText("Create Agent");
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(axiosInstance.post).toHaveBeenCalledWith("/agents", {
        name: "New Agent",
        email: "new@example.com",
        phone: "555-1234",
        password: "password123",
        initialStatus: "active",
      });
    });

    expect(global.alert).toHaveBeenCalledWith("Agent created successfully!");
  });

  it("opens agent activity modal when Activity button is clicked", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockAgents) // initial load
      .mockResolvedValueOnce({
        // agent activity
        data: {
          success: true,
          data: {
            activities: [
              {
                id: "1",
                action: "login",
                created_at: "2023-01-15T10:00:00Z",
                activity_category: "auth",
                ip_address: "192.168.1.1",
                request_method: "POST",
                request_url: "/api/auth/login",
                response_message: "Login successful",
              },
            ],
          },
        },
      });

    render(<AgentManagement />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("John Agent")).toBeInTheDocument();
    });

    // Click Activity button for first agent
    const activityButtons = screen.getAllByText("Activity");
    fireEvent.click(activityButtons[0]);

    await waitFor(() => {
      expect(screen.getByText("Activity for: John Agent")).toBeInTheDocument();
      expect(axiosInstance.get).toHaveBeenCalledWith(
        "/agents/1/activity?days=30"
      );
    });
  });

  it("handles agent status change", async () => {
    axiosInstance.get
      .mockResolvedValueOnce(mockAgents) // initial load
      .mockResolvedValueOnce(mockAgents); // refresh after status change

    axiosInstance.put.mockResolvedValueOnce({
      data: { success: true, message: "Agent suspended successfully" },
    });

    // Mock window.prompt and alert
    global.prompt = jest.fn().mockReturnValue("Violation of policy");
    global.alert = jest.fn();

    render(<AgentManagement />);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText("John Agent")).toBeInTheDocument();
    });

    // Click Suspend button for active agent
    const suspendButton = screen.getByText("Suspend");
    fireEvent.click(suspendButton);

    await waitFor(() => {
      expect(axiosInstance.put).toHaveBeenCalledWith("/agents/1/status", {
        status: "suspended",
        reason: "Violation of policy",
      });
    });

    expect(global.alert).toHaveBeenCalledWith("Agent suspended successfully!");
  });

  it("displays error message when API fails", async () => {
    axiosInstance.get.mockRejectedValueOnce(new Error("Network error"));

    render(<AgentManagement />);

    await waitFor(() => {
      expect(screen.getByText("Failed to fetch agents")).toBeInTheDocument();
    });
  });

  it("displays loading state while fetching data", () => {
    // Mock a pending promise
    axiosInstance.get.mockImplementation(() => new Promise(() => {}));

    render(<AgentManagement />);

    expect(screen.getByText("Loading agents...")).toBeInTheDocument();
  });

  it("disables Previous button on first page", async () => {
    axiosInstance.get.mockResolvedValueOnce(mockAgents);

    render(<AgentManagement />);

    await waitFor(() => {
      const prevButton = screen.getByText("← Previous");
      expect(prevButton).toBeDisabled();
    });
  });

  it("enables Next button when there are more pages", async () => {
    axiosInstance.get.mockResolvedValueOnce(mockAgents);

    render(<AgentManagement />);

    await waitFor(() => {
      const nextButton = screen.getByText("Next →");
      expect(nextButton).not.toBeDisabled();
    });
  });
});

export {};
