(function () {
    "use strict";

    // ---------- Helpers ----------
    function getAuthToken() {
        const lsToken = localStorage.getItem("zamzam_token") || localStorage.getItem("token");
        if (lsToken) return lsToken;

        const match = document.cookie.match(/(?:^|;\s*)(?:zamzam_token|token)=([^;]*)/);
        return match ? decodeURIComponent(match[1]) : "";
    }

    function escapeHtml(value) {
        if (value === null || value === undefined) return "";
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function normalizeApiBaseUrl(rawUrl) {
        let base = (rawUrl || "https://localhost:7148").trim().replace(/\/+$/, "");
        if (window.location.protocol === "https:" && base.startsWith("http://localhost:")) {
            base = base.replace(/^http:\/\//i, "https://");
        }
        return base;
    }

    function resolveImageUrl(apiBaseUrl, imagePath) {
        if (!imagePath) return "";
        if (/^https?:\/\//i.test(imagePath)) return imagePath;
        const cleanPath = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
        return `${apiBaseUrl}${cleanPath}`;
    }

    function formatDate(isoString) {
        if (!isoString) return "—";
        const date = new Date(isoString);
        if (isNaN(date.getTime())) return escapeHtml(isoString);
        return date.toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }

    function formatDateTime(isoString) {
        if (!isoString) return "—";
        const date = new Date(isoString);
        if (isNaN(date.getTime())) return escapeHtml(isoString);
        return date.toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        }) + " " + date.toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    // ---------- Init ----------
    document.addEventListener("DOMContentLoaded", function () {
        const container = document.getElementById("jobPostPageContainer");
        if (!container) return;

        const apiBaseUrl = normalizeApiBaseUrl(container.getAttribute("data-api-base-url"));

        const state = {
            pageNumber: 1,
            pageSize: 20,
            searchTerm: "",
            items: [],
            totalCount: 0,
            totalPages: 1
        };

        // DOM references
        const tableEl = document.getElementById("jobPostTable");
        const tbodyEl = document.getElementById("jobPostTableBody");
        const emptyStateEl = document.getElementById("tableEmptyState");
        const loadingStateEl = document.getElementById("tableLoadingState");
        const noResultsStateEl = document.getElementById("tableNoResultsState");
        const errorStateEl = document.getElementById("tableErrorState");
        const errorMsgTextEl = document.getElementById("errorMessageText");
        const countSummaryEl = document.getElementById("tableCountSummary");
        const paginationNavEl = document.getElementById("jobPostPaginationNav");
        const paginationUlEl = document.getElementById("jobPostPaginationUl");

        const searchInputEl = document.getElementById("searchJobPostInput");
        const searchClearBtn = document.getElementById("searchClearBtn");
        const btnSearchSubmit = document.getElementById("btnSearchSubmit");
        const btnResetFilters = document.getElementById("btnResetFilters");
        const filterPageSizeEl = document.getElementById("filterPageSize");
        const btnRetryJobPosts = document.getElementById("btnRetryJobPosts");
        const btnRefreshJobPosts = document.getElementById("btnRefreshJobPosts");

        // View Modal elements
        const viewModalEl = document.getElementById("viewJobPostModal");
        const viewPosterWrapperEl = document.getElementById("viewJobPosterWrapper");
        const viewPosterImgEl = document.getElementById("viewJobPosterImg");
        const viewJobTitleEl = document.getElementById("viewJobTitle");
        const viewJobDeptEl = document.getElementById("viewJobDepartment");
        const viewJobTypeEl = document.getElementById("viewJobEmploymentType");
        const viewBadgeIdEl = document.getElementById("viewJobBadgeId");
        const viewExperienceEl = document.getElementById("viewJobExperience");
        const viewSalaryEl = document.getElementById("viewJobSalary");
        const viewLocationEl = document.getElementById("viewJobLocation");
        const viewDeadlineEl = document.getElementById("viewJobDeadline");
        const viewCreatedOnEl = document.getElementById("viewJobCreatedOn");
        const viewOverviewEl = document.getElementById("viewJobOverview");
        const viewResponsibilitiesEl = document.getElementById("viewJobResponsibilities");
        const viewQualificationsEl = document.getElementById("viewJobQualifications");

        // ---------- API Helper ----------
        async function apiFetch(url, options = {}) {
            const token = getAuthToken();
            const headers = new Headers(options.headers || {});
            headers.set("Accept", "application/json");
            if (token && !headers.has("Authorization")) {
                headers.set("Authorization", `Bearer ${token}`);
            }

            const response = await fetch(url, {
                ...options,
                headers
            });

            let payload = null;
            const contentType = response.headers.get("content-type") || "";
            if (contentType.includes("application/json")) {
                payload = await response.json();
            } else {
                const text = await response.text();
                try {
                    payload = text ? JSON.parse(text) : null;
                } catch {
                    payload = { succeeded: response.ok, message: text || response.statusText };
                }
            }

            if (!response.ok) {
                const msg = (payload && (payload.message || payload.title)) || `Request failed (${response.status})`;
                const err = new Error(msg);
                err.payload = payload;
                err.status = response.status;
                throw err;
            }

            if (payload && payload.succeeded === false) {
                const err = new Error(payload.message || "Operation failed.");
                err.payload = payload;
                throw err;
            }

            return payload;
        }

        // ---------- Table UI State Management ----------
        function setTableViewState(mode, errorMessage = "") {
            tableEl.classList.add("d-none");
            emptyStateEl.classList.add("d-none");
            loadingStateEl.classList.add("d-none");
            noResultsStateEl.classList.add("d-none");
            errorStateEl.classList.add("d-none");

            if (mode === "loading") {
                loadingStateEl.classList.remove("d-none");
            } else if (mode === "table") {
                tableEl.classList.remove("d-none");
            } else if (mode === "empty") {
                emptyStateEl.classList.remove("d-none");
            } else if (mode === "no-results") {
                noResultsStateEl.classList.remove("d-none");
            } else if (mode === "error") {
                if (errorMsgTextEl) errorMsgTextEl.textContent = errorMessage || "Failed to load job posts.";
                errorStateEl.classList.remove("d-none");
            }
        }

        function hasActiveFilters() {
            return Boolean(state.searchTerm.trim());
        }

        // ---------- Load & Render Job Posts ----------
        async function loadJobPosts() {
            setTableViewState("loading");
            if (paginationNavEl) paginationNavEl.classList.add("d-none");

            try {
                const params = new URLSearchParams();
                if (state.searchTerm.trim()) {
                    params.set("SearchTerm", state.searchTerm.trim());
                }
                params.set("PageNumber", String(state.pageNumber));
                params.set("PageSize", String(state.pageSize));

                const res = await apiFetch(`${apiBaseUrl}/api/JobPosts/GetAll?${params.toString()}`);
                const data = res && res.data ? res.data : {};
                const items = Array.isArray(data.items) ? data.items : [];

                state.items = items;
                state.totalCount = typeof data.totalCount === "number" ? data.totalCount : items.length;
                state.totalPages = typeof data.totalPages === "number" && data.totalPages > 0 ? data.totalPages : 1;
                state.pageNumber = typeof data.pageNumber === "number" && data.pageNumber > 0 ? data.pageNumber : state.pageNumber;

                if (items.length === 0) {
                    setTableViewState(hasActiveFilters() ? "no-results" : "empty");
                    if (countSummaryEl) {
                        countSummaryEl.textContent = "Showing 0 to 0 of 0 entries";
                    }
                    return;
                }

                renderTableRows(items);
                renderPagination(data);
                setTableViewState("table");
            } catch (err) {
                setTableViewState("error", err.message || "Unable to fetch job posts.");
                if (countSummaryEl) {
                    countSummaryEl.textContent = "Error loading job posts";
                }
            }
        }

        function renderTableRows(items) {
            tbodyEl.innerHTML = items.map(item => {
                const title = escapeHtml(item.jobTitle || "Untitled Position");
                const dept = escapeHtml(item.departmentName || "General");
                const empType = escapeHtml(item.employmentTypeName || "Full-Time");
                const experience = escapeHtml(item.experience || "—");
                const salary = escapeHtml(item.salary || "Negotiable");
                const location = escapeHtml(item.jobLocation || "—");
                const deadline = formatDate(item.applicationDeadline);
                const posterUrl = resolveImageUrl(apiBaseUrl, item.posterPath);

                const thumbHtml = posterUrl
                    ? `<img src="${escapeHtml(posterUrl)}" alt="${title}" class="jobpost-thumb" onerror="this.style.display='none'; this.nextElementSibling.classList.remove('d-none');" />
                       <div class="jobpost-thumb-fallback d-none"><i class="bi bi-briefcase"></i></div>`
                    : `<div class="jobpost-thumb-fallback"><i class="bi bi-briefcase"></i></div>`;

                return `
                    <tr data-id="${item.id}">
                        <td>
                            <span class="jobpost-id-pill">#${item.id}</span>
                        </td>
                        <td>
                            <div class="d-flex align-items-center gap-3">
                                ${thumbHtml}
                                <div class="d-flex flex-column gap-1">
                                    <span class="jobpost-title-text">${title}</span>
                                    <div class="d-flex flex-wrap align-items-center gap-1">
                                        <span class="jobpost-meta-badge badge-dept">
                                            <i class="bi bi-building"></i> ${dept}
                                        </span>
                                        <span class="jobpost-meta-badge badge-type">
                                            <i class="bi bi-clock"></i> ${empType}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </td>
                        <td>
                            <div class="d-flex flex-column">
                                <span class="fw-semibold text-dark">${experience}</span>
                                <span class="small text-muted"><i class="bi bi-cash-stack me-1"></i>${salary}</span>
                            </div>
                        </td>
                        <td>
                            <span class="text-secondary"><i class="bi bi-geo-alt me-1 text-primary"></i>${location}</span>
                        </td>
                        <td class="text-muted small fw-medium text-nowrap">
                            <i class="bi bi-calendar-event me-1"></i>${deadline}
                        </td>
                        <td class="text-end">
                            <div class="jobpost-actions-group">
                                <button type="button"
                                        class="btn-action-icon btn-action-view btn-view-jobpost"
                                        data-id="${item.id}"
                                        title="View Job Post Details">
                                    <i class="bi bi-eye"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join("");

            const startIdx = (state.pageNumber - 1) * state.pageSize + 1;
            const endIdx = Math.min(startIdx + items.length - 1, state.totalCount);
            if (countSummaryEl) {
                countSummaryEl.textContent = `Showing ${startIdx} to ${endIdx} of ${state.totalCount} entries`;
            }
        }

        function renderPagination(data) {
            if (!paginationNavEl || !paginationUlEl) return;
            const totalPages = data.totalPages || 1;
            const currentPage = data.pageNumber || 1;

            if (totalPages <= 1) {
                paginationNavEl.classList.add("d-none");
                paginationUlEl.innerHTML = "";
                return;
            }

            paginationNavEl.classList.remove("d-none");
            let html = "";

            html += `
                <li class="page-item ${data.hasPreviousPage ? "" : "disabled"}">
                    <button type="button" class="page-link" data-page="${currentPage - 1}" ${data.hasPreviousPage ? "" : "disabled"}>
                        <i class="bi bi-chevron-left"></i>
                    </button>
                </li>
            `;

            const maxVisible = 5;
            let startPage = Math.max(1, currentPage - Math.floor(maxVisible / 2));
            let endPage = Math.min(totalPages, startPage + maxVisible - 1);
            if (endPage - startPage + 1 < maxVisible) {
                startPage = Math.max(1, endPage - maxVisible + 1);
            }

            for (let p = startPage; p <= endPage; p++) {
                html += `
                    <li class="page-item ${p === currentPage ? "active" : ""}">
                        <button type="button" class="page-link" data-page="${p}">${p}</button>
                    </li>
                `;
            }

            html += `
                <li class="page-item ${data.hasNextPage ? "" : "disabled"}">
                    <button type="button" class="page-link" data-page="${currentPage + 1}" ${data.hasNextPage ? "" : "disabled"}>
                        <i class="bi bi-chevron-right"></i>
                    </button>
                </li>
            `;

            paginationUlEl.innerHTML = html;
        }

        // ---------- View Details Modal ----------
        function openViewModal(id) {
            const item = state.items.find(x => x.id === id);
            if (!item || !viewModalEl) return;

            const posterUrl = resolveImageUrl(apiBaseUrl, item.posterPath);
            if (posterUrl && viewPosterWrapperEl && viewPosterImgEl) {
                viewPosterImgEl.src = posterUrl;
                viewPosterImgEl.onerror = function () {
                    viewPosterWrapperEl.classList.add("d-none");
                };
                viewPosterWrapperEl.classList.remove("d-none");
            } else if (viewPosterWrapperEl) {
                viewPosterWrapperEl.classList.add("d-none");
            }

            if (viewJobTitleEl) viewJobTitleEl.textContent = item.jobTitle || "Untitled Position";
            if (viewJobDeptEl) viewJobDeptEl.textContent = item.departmentName || "General";
            if (viewJobTypeEl) viewJobTypeEl.textContent = item.employmentTypeName || "Full-Time";
            if (viewBadgeIdEl) viewBadgeIdEl.textContent = `#${item.id}`;
            if (viewExperienceEl) viewExperienceEl.textContent = item.experience || "—";
            if (viewSalaryEl) viewSalaryEl.textContent = item.salary || "Negotiable";
            if (viewLocationEl) viewLocationEl.textContent = item.jobLocation || "—";
            if (viewDeadlineEl) viewDeadlineEl.textContent = formatDateTime(item.applicationDeadline);
            if (viewCreatedOnEl) viewCreatedOnEl.textContent = formatDateTime(item.createdOn);
            if (viewOverviewEl) viewOverviewEl.textContent = item.roleOverview || "No overview provided.";

            if (viewResponsibilitiesEl) {
                const respList = Array.isArray(item.jobResponsibilities)
                    ? [...item.jobResponsibilities].sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0))
                    : [];
                viewResponsibilitiesEl.innerHTML = respList.length > 0
                    ? respList.map(r => `<li>${escapeHtml(r.description || "")}</li>`).join("")
                    : `<li class="text-muted">None specified.</li>`;
            }

            if (viewQualificationsEl) {
                const qualList = Array.isArray(item.jobQualifications)
                    ? [...item.jobQualifications].sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0))
                    : [];
                viewQualificationsEl.innerHTML = qualList.length > 0
                    ? qualList.map(q => `<li>${escapeHtml(q.description || "")}</li>`).join("")
                    : `<li class="text-muted">None specified.</li>`;
            }

            if (window.bootstrap && window.bootstrap.Modal) {
                window.bootstrap.Modal.getOrCreateInstance(viewModalEl).show();
            }
        }

        // ---------- Search & Filter Events ----------
        let searchDebounceTimer = null;

        function toggleClearButton() {
            if (!searchClearBtn || !searchInputEl) return;
            searchClearBtn.style.display = searchInputEl.value.trim() ? "block" : "none";
        }

        function executeSearch() {
            state.searchTerm = searchInputEl ? searchInputEl.value : "";
            state.pageNumber = 1;
            toggleClearButton();
            loadJobPosts();
        }

        if (searchInputEl) {
            searchInputEl.addEventListener("input", function () {
                toggleClearButton();
                clearTimeout(searchDebounceTimer);
                searchDebounceTimer = setTimeout(() => {
                    executeSearch();
                }, 350);
            });

            searchInputEl.addEventListener("keydown", function (e) {
                if (e.key === "Enter") {
                    e.preventDefault();
                    clearTimeout(searchDebounceTimer);
                    executeSearch();
                }
            });
        }

        if (btnSearchSubmit) {
            btnSearchSubmit.addEventListener("click", function () {
                clearTimeout(searchDebounceTimer);
                executeSearch();
            });
        }

        if (searchClearBtn) {
            searchClearBtn.addEventListener("click", function () {
                if (searchInputEl) searchInputEl.value = "";
                clearTimeout(searchDebounceTimer);
                executeSearch();
            });
        }

        if (btnResetFilters) {
            btnResetFilters.addEventListener("click", function () {
                if (searchInputEl) searchInputEl.value = "";
                if (filterPageSizeEl) filterPageSizeEl.value = "20";
                state.searchTerm = "";
                state.pageSize = 20;
                state.pageNumber = 1;
                toggleClearButton();
                loadJobPosts();
            });
        }

        if (filterPageSizeEl) {
            filterPageSizeEl.addEventListener("change", function () {
                const parsed = parseInt(this.value, 10);
                state.pageSize = !isNaN(parsed) && parsed > 0 ? parsed : 20;
                state.pageNumber = 1;
                loadJobPosts();
            });
        }

        if (btnRetryJobPosts) {
            btnRetryJobPosts.addEventListener("click", loadJobPosts);
        }

        if (btnRefreshJobPosts) {
            btnRefreshJobPosts.addEventListener("click", loadJobPosts);
        }

        if (paginationUlEl) {
            paginationUlEl.addEventListener("click", function (e) {
                const btn = e.target.closest("button[data-page]");
                if (!btn || btn.disabled) return;
                const targetPage = parseInt(btn.getAttribute("data-page"), 10);
                if (!isNaN(targetPage) && targetPage >= 1 && targetPage <= state.totalPages && targetPage !== state.pageNumber) {
                    state.pageNumber = targetPage;
                    loadJobPosts();
                }
            });
        }

        if (tbodyEl) {
            tbodyEl.addEventListener("click", function (e) {
                const viewBtn = e.target.closest(".btn-view-jobpost");
                if (viewBtn) {
                    const id = parseInt(viewBtn.getAttribute("data-id"), 10);
                    if (!isNaN(id)) openViewModal(id);
                }
            });
        }

        // Initial load
        toggleClearButton();
        loadJobPosts();
    });
})();
