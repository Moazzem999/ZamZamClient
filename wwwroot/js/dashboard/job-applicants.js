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

    function resolveFileUrl(apiBaseUrl, filePath) {
        if (!filePath) return "";
        if (/^https?:\/\//i.test(filePath)) return filePath;
        const cleanPath = filePath.startsWith("/") ? filePath : `/${filePath}`;
        return `${apiBaseUrl}${cleanPath}`;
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

    function getInitials(fullName) {
        const parts = (fullName || "").trim().split(/\s+/).filter(Boolean);
        if (parts.length === 0) return "?";
        if (parts.length === 1) return parts[0][0].toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    function formatSalary(val) {
        if (val === null || val === undefined || val === "") return "—";
        const num = Number(val);
        if (!isNaN(num)) return num.toLocaleString("en-US");
        return escapeHtml(String(val));
    }

    function showToast(message, isError = false) {
        const toastEl = document.getElementById("dashToast");
        const msgEl = document.getElementById("dashToastMessage");
        if (!toastEl || !msgEl) return;

        msgEl.textContent = message || (isError ? "Operation failed." : "Operation completed.");
        const iconEl = toastEl.querySelector(".dash-toast-icon");
        if (iconEl) {
            iconEl.className = isError
                ? "bi bi-exclamation-triangle-fill text-danger fs-5 dash-toast-icon"
                : "bi bi-check-circle-fill text-success fs-5 dash-toast-icon";
        }

        if (window.bootstrap && window.bootstrap.Toast) {
            window.bootstrap.Toast.getOrCreateInstance(toastEl, { delay: 3500 }).show();
        }
    }

    // ---------- Init ----------
    document.addEventListener("DOMContentLoaded", function () {
        const container = document.getElementById("jobApplicantPageContainer");
        if (!container) return;

        const apiBaseUrl = normalizeApiBaseUrl(container.getAttribute("data-api-base-url"));

        const state = {
            jobPostId: null,
            jobPostTitle: "",
            pageNumber: 1,
            pageSize: 50,
            searchTerm: "",
            items: [],
            totalCount: 0,
            totalPages: 1,
            deleteTargetId: null,
            permissions: {
                isInsert: false,
                isModify: false,
                isDelete: false
            }
        };

        // DOM references
        const tableEl = document.getElementById("applicantTable");
        const tbodyEl = document.getElementById("applicantTableBody");
        const selectJobStateEl = document.getElementById("tableSelectJobState");
        const emptyStateEl = document.getElementById("tableEmptyState");
        const loadingStateEl = document.getElementById("tableLoadingState");
        const noResultsStateEl = document.getElementById("tableNoResultsState");
        const errorStateEl = document.getElementById("tableErrorState");
        const errorMsgTextEl = document.getElementById("errorMessageText");
        const countSummaryEl = document.getElementById("tableCountSummary");
        const paginationNavEl = document.getElementById("applicantPaginationNav");
        const paginationUlEl = document.getElementById("applicantPaginationUl");

        const jobPostSearchInputEl = document.getElementById("jobPostSearchInput");
        const selectedJobPostIdEl = document.getElementById("selectedJobPostId");
        const jobPostSearchClearBtn = document.getElementById("jobPostSearchClear");
        const jobPostDropdownEl = document.getElementById("jobPostAutocompleteDropdown");

        const searchInputEl = document.getElementById("searchApplicantInput");
        const searchClearBtn = document.getElementById("searchClearBtn");
        const btnSearchSubmit = document.getElementById("btnSearchSubmit");
        const btnResetFilters = document.getElementById("btnResetFilters");
        const filterPageSizeEl = document.getElementById("filterPageSize");
        const btnRetryApplicants = document.getElementById("btnRetryApplicants");
        const btnRefreshApplicants = document.getElementById("btnRefreshApplicants");

        // View Modal elements
        const viewModalEl = document.getElementById("viewApplicantModal");
        const viewAvatarEl = document.getElementById("viewApplicantAvatar");
        const viewNameEl = document.getElementById("viewApplicantName");
        const viewJobTitleEl = document.getElementById("viewApplicantJobTitle");
        const viewBadgeIdEl = document.getElementById("viewApplicantBadgeId");
        const viewEmailEl = document.getElementById("viewApplicantEmail");
        const viewPhoneEl = document.getElementById("viewApplicantPhone");
        const viewExperienceEl = document.getElementById("viewApplicantExperience");
        const viewSalaryEl = document.getElementById("viewApplicantSalary");
        const viewPortfolioEl = document.getElementById("viewApplicantPortfolio");
        const viewAppliedOnEl = document.getElementById("viewApplicantAppliedOn");
        const viewResumeWrapperEl = document.getElementById("viewApplicantResumeWrapper");
        const viewResumeLinkEl = document.getElementById("viewApplicantResumeLink");

        // Delete Modal elements
        const deleteModalEl = document.getElementById("deleteApplicantModal");
        const deleteTargetNameEl = document.getElementById("deleteApplicantTargetName");
        const deleteTargetJobEl = document.getElementById("deleteApplicantTargetJob");
        const deleteTargetIdEl = document.getElementById("deleteApplicantTargetId");
        const btnConfirmDelete = document.getElementById("btnConfirmDeleteApplicant");
        const btnConfirmDeleteText = document.getElementById("btnConfirmDeleteApplicantText");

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
            selectJobStateEl.classList.add("d-none");
            emptyStateEl.classList.add("d-none");
            loadingStateEl.classList.add("d-none");
            noResultsStateEl.classList.add("d-none");
            errorStateEl.classList.add("d-none");

            if (mode === "loading") {
                loadingStateEl.classList.remove("d-none");
            } else if (mode === "table") {
                tableEl.classList.remove("d-none");
            } else if (mode === "select-job") {
                selectJobStateEl.classList.remove("d-none");
            } else if (mode === "empty") {
                emptyStateEl.classList.remove("d-none");
            } else if (mode === "no-results") {
                noResultsStateEl.classList.remove("d-none");
            } else if (mode === "error") {
                if (errorMsgTextEl) errorMsgTextEl.textContent = errorMessage || "Failed to load applicants.";
                errorStateEl.classList.remove("d-none");
            }
        }

        function hasActiveFilters() {
            return Boolean(state.searchTerm.trim());
        }

        // ---------- JobPost Autocomplete ----------
        let jobPostDebounce = null;
        let activeDropdownIndex = -1;

        function toggleJobPostClearButton() {
            if (!jobPostSearchClearBtn || !jobPostSearchInputEl) return;
            jobPostSearchClearBtn.style.display = jobPostSearchInputEl.value.trim() ? "block" : "none";
        }

        function showJobPostDropdown() {
            if (jobPostDropdownEl) jobPostDropdownEl.classList.remove("d-none");
        }

        function hideJobPostDropdown() {
            if (jobPostDropdownEl) jobPostDropdownEl.classList.add("d-none");
            activeDropdownIndex = -1;
        }

        async function fetchJobPostsForDropdown(query) {
            if (!jobPostDropdownEl) return;
            const trimmed = (query || "").trim();
            const endpoint = trimmed
                ? `${apiBaseUrl}/api/JobPosts/GetByName/${encodeURIComponent(trimmed)}`
                : `${apiBaseUrl}/api/JobPosts/GetAll?PageNumber=1&PageSize=20`;

            jobPostDropdownEl.innerHTML = `<div class="jobpost-autocomplete-empty"><div class="spinner-border spinner-border-sm text-primary me-2"></div>Searching job posts...</div>`;
            showJobPostDropdown();

            try {
                const res = await apiFetch(endpoint);
                const list = Array.isArray(res && res.data)
                    ? res.data
                    : (res && res.data && Array.isArray(res.data.items) ? res.data.items : []);
                renderJobPostDropdown(list);
            } catch {
                jobPostDropdownEl.innerHTML = `<div class="jobpost-autocomplete-empty text-danger">Failed to load job posts</div>`;
                showJobPostDropdown();
            }
        }

        function renderJobPostDropdown(jobPosts) {
            if (!jobPostDropdownEl) return;
            if (!jobPosts.length) {
                jobPostDropdownEl.innerHTML = `<div class="jobpost-autocomplete-empty">No matching job posts found</div>`;
                showJobPostDropdown();
                return;
            }

            activeDropdownIndex = -1;
            jobPostDropdownEl.innerHTML = jobPosts.map(job => {
                const isSelected = state.jobPostId && Number(state.jobPostId) === Number(job.id);
                return `
                    <div class="jobpost-autocomplete-item ${isSelected ? "selected" : ""}"
                         data-job-id="${job.id}"
                         data-job-title="${escapeHtml(job.jobTitle || "")}">
                        <span class="text-truncate"><i class="bi bi-briefcase me-2 text-primary"></i>${escapeHtml(job.jobTitle || "Untitled")}</span>
                        <span class="badge bg-light text-muted border">#${escapeHtml(job.id)}</span>
                    </div>
                `;
            }).join("");
            showJobPostDropdown();
        }

        function selectJobPost(id, title) {
            state.jobPostId = id;
            state.jobPostTitle = title || "";
            state.pageNumber = 1;
            if (selectedJobPostIdEl) selectedJobPostIdEl.value = String(id);
            if (jobPostSearchInputEl) jobPostSearchInputEl.value = state.jobPostTitle;
            toggleJobPostClearButton();
            hideJobPostDropdown();
            loadApplicants();
        }

        function highlightDropdownItem(items, newIndex) {
            items.forEach(el => el.classList.remove("keyboard-active"));
            if (newIndex >= 0 && newIndex < items.length) {
                activeDropdownIndex = newIndex;
                const target = items[activeDropdownIndex];
                target.classList.add("keyboard-active");
                target.scrollIntoView({ block: "nearest" });
            } else {
                activeDropdownIndex = -1;
            }
        }

        if (jobPostSearchInputEl && jobPostDropdownEl) {
            jobPostSearchInputEl.addEventListener("focus", function () {
                fetchJobPostsForDropdown(jobPostSearchInputEl.value);
            });

            jobPostSearchInputEl.addEventListener("input", function () {
                toggleJobPostClearButton();
                clearTimeout(jobPostDebounce);
                jobPostDebounce = setTimeout(() => {
                    fetchJobPostsForDropdown(jobPostSearchInputEl.value);
                }, 300);
            });

            jobPostSearchInputEl.addEventListener("keydown", function (e) {
                const items = Array.from(jobPostDropdownEl.querySelectorAll(".jobpost-autocomplete-item"));
                if (e.key === "ArrowDown") {
                    e.preventDefault();
                    if (jobPostDropdownEl.classList.contains("d-none")) {
                        fetchJobPostsForDropdown(jobPostSearchInputEl.value);
                    } else if (items.length) {
                        highlightDropdownItem(items, (activeDropdownIndex + 1) % items.length);
                    }
                } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    if (items.length) {
                        highlightDropdownItem(items, activeDropdownIndex <= 0 ? items.length - 1 : activeDropdownIndex - 1);
                    }
                } else if (e.key === "Enter") {
                    if (!jobPostDropdownEl.classList.contains("d-none") && activeDropdownIndex >= 0 && items[activeDropdownIndex]) {
                        e.preventDefault();
                        const itemEl = items[activeDropdownIndex];
                        const id = parseInt(itemEl.getAttribute("data-job-id"), 10);
                        const title = itemEl.getAttribute("data-job-title") || "";
                        if (!isNaN(id)) selectJobPost(id, title);
                    }
                } else if (e.key === "Escape") {
                    hideJobPostDropdown();
                }
            });

            jobPostDropdownEl.addEventListener("click", function (e) {
                const itemEl = e.target.closest(".jobpost-autocomplete-item");
                if (!itemEl) return;
                const id = parseInt(itemEl.getAttribute("data-job-id"), 10);
                const title = itemEl.getAttribute("data-job-title") || "";
                if (!isNaN(id)) selectJobPost(id, title);
            });

            document.addEventListener("click", function (e) {
                if (!e.target.closest(".jobpost-autocomplete-wrapper")) {
                    hideJobPostDropdown();
                }
            });
        }

        if (jobPostSearchClearBtn) {
            jobPostSearchClearBtn.addEventListener("click", function () {
                state.jobPostId = null;
                state.jobPostTitle = "";
                state.items = [];
                if (selectedJobPostIdEl) selectedJobPostIdEl.value = "";
                if (jobPostSearchInputEl) jobPostSearchInputEl.value = "";
                toggleJobPostClearButton();
                if (paginationNavEl) paginationNavEl.classList.add("d-none");
                if (countSummaryEl) countSummaryEl.textContent = "Showing 0 to 0 of 0 entries";
                setTableViewState("select-job");
            });
        }

        // ---------- Load & Render Applicants ----------
        async function loadApplicants() {
            if (!state.jobPostId) {
                if (paginationNavEl) paginationNavEl.classList.add("d-none");
                if (countSummaryEl) countSummaryEl.textContent = "Showing 0 to 0 of 0 entries";
                setTableViewState("select-job");
                return;
            }

            setTableViewState("loading");
            if (paginationNavEl) paginationNavEl.classList.add("d-none");

            try {
                const params = new URLSearchParams();
                params.set("JobPostId", String(state.jobPostId));
                if (state.searchTerm.trim()) {
                    params.set("SearchTerm", state.searchTerm.trim());
                }
                params.set("PageNumber", String(state.pageNumber));
                params.set("PageSize", String(state.pageSize));

                const res = await apiFetch(`${apiBaseUrl}/api/JobApplicants/GetAllByJobPostId?${params.toString()}`);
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
                setTableViewState("error", err.message || "Unable to fetch job applicants.");
                if (countSummaryEl) {
                    countSummaryEl.textContent = "Error loading applicants";
                }
            }
        }

        function renderTableRows(items) {
            tbodyEl.innerHTML = items.map(item => {
                const fullName = escapeHtml(item.fullName || "Unknown Candidate");
                const initials = escapeHtml(getInitials(item.fullName));
                const email = escapeHtml(item.email || "—");
                const phone = escapeHtml(item.phoneNumber || "—");
                const jobTitle = escapeHtml(item.jobTitle || state.jobPostTitle || "—");
                const experience = item.yearsOfExperience ? `${escapeHtml(item.yearsOfExperience)} yrs` : "—";
                const salary = formatSalary(item.expectedSalary);
                const appliedOn = formatDateTime(item.createdOn);
                const resumeUrl = resolveFileUrl(apiBaseUrl, item.resumePath);

                const resumeBtnHtml = resumeUrl
                    ? `<a href="${escapeHtml(resumeUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-primary btn-sm rounded-3 d-inline-flex align-items-center gap-1 fw-semibold" title="View / Download Resume">
                           <i class="bi bi-file-earmark-pdf"></i>
                           <span>Resume</span>
                       </a>`
                    : `<span class="text-muted small">—</span>`;

                return `
                    <tr data-id="${item.id}">
                        <td>
                            <span class="applicant-id-pill">#${item.id}</span>
                        </td>
                        <td>
                            <div class="d-flex align-items-center gap-3">
                                <div class="applicant-avatar-circle">${initials}</div>
                                <div class="d-flex flex-column">
                                    <span class="applicant-name-text">${fullName}</span>
                                    <span class="small text-muted"><i class="bi bi-envelope me-1"></i>${email}</span>
                                    <span class="small text-muted"><i class="bi bi-telephone me-1"></i>${phone}</span>
                                </div>
                            </div>
                        </td>
                        <td>
                            <span class="fw-semibold text-dark">${jobTitle}</span>
                        </td>
                        <td>
                            <div class="d-flex flex-column">
                                <span class="fw-semibold text-dark">${experience}</span>
                                <span class="small text-muted"><i class="bi bi-cash-stack me-1"></i>Expected: ${salary}</span>
                            </div>
                        </td>
                        <td class="text-muted small fw-medium text-nowrap">
                            ${appliedOn}
                        </td>
                        <td>
                            ${resumeBtnHtml}
                        </td>
                        <td class="text-end">
                            <div class="applicant-actions-group">
                                <button type="button"
                                        class="btn-action-icon btn-action-view btn-view-applicant"
                                        data-id="${item.id}"
                                        title="View Applicant Details">
                                    <i class="bi bi-eye"></i>
                                </button>
                                ${state.permissions.isDelete ? `
                                <button type="button"
                                        class="btn-action-icon btn-action-delete btn-delete-applicant"
                                        data-id="${item.id}"
                                        title="Delete Applicant">
                                    <i class="bi bi-trash"></i>
                                </button>
                                ` : ""}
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

            if (state.totalCount === 0) {
                paginationNavEl.classList.add("d-none");
                paginationUlEl.innerHTML = "";
                return;
            }

            paginationNavEl.classList.remove("d-none");
            let html = "";

            const hasPrev = Boolean(data.hasPreviousPage) && currentPage > 1;
            const hasNext = Boolean(data.hasNextPage) && currentPage < totalPages;

            html += `
                <li class="page-item ${hasPrev ? "" : "disabled"}">
                    <button type="button" class="page-link" data-page="${currentPage - 1}" ${hasPrev ? "" : "disabled"}>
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
                <li class="page-item ${hasNext ? "" : "disabled"}">
                    <button type="button" class="page-link" data-page="${currentPage + 1}" ${hasNext ? "" : "disabled"}>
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

            if (viewAvatarEl) viewAvatarEl.textContent = getInitials(item.fullName);
            if (viewNameEl) viewNameEl.textContent = item.fullName || "Unknown Candidate";
            if (viewJobTitleEl) viewJobTitleEl.textContent = item.jobTitle || state.jobPostTitle || "—";
            if (viewBadgeIdEl) viewBadgeIdEl.textContent = `#${item.id}`;

            if (viewEmailEl) {
                viewEmailEl.textContent = item.email || "—";
                viewEmailEl.href = item.email ? `mailto:${item.email}` : "#";
            }
            if (viewPhoneEl) {
                viewPhoneEl.textContent = item.phoneNumber || "—";
                viewPhoneEl.href = item.phoneNumber ? `tel:${item.phoneNumber}` : "#";
            }
            if (viewExperienceEl) {
                viewExperienceEl.textContent = item.yearsOfExperience ? `${item.yearsOfExperience} Years` : "—";
            }
            if (viewSalaryEl) {
                viewSalaryEl.textContent = formatSalary(item.expectedSalary);
            }
            if (viewPortfolioEl) {
                if (item.portfolioLinkedInUrl) {
                    const safeUrl = escapeHtml(item.portfolioLinkedInUrl);
                    viewPortfolioEl.innerHTML = `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="text-decoration-none">${safeUrl}</a>`;
                } else {
                    viewPortfolioEl.textContent = "—";
                }
            }
            if (viewAppliedOnEl) {
                viewAppliedOnEl.textContent = formatDateTime(item.createdOn);
            }

            const resumeUrl = resolveFileUrl(apiBaseUrl, item.resumePath);
            if (viewResumeWrapperEl && viewResumeLinkEl) {
                if (resumeUrl) {
                    viewResumeLinkEl.href = resumeUrl;
                    viewResumeWrapperEl.classList.remove("d-none");
                } else {
                    viewResumeWrapperEl.classList.add("d-none");
                }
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
            loadApplicants();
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
                if (filterPageSizeEl) filterPageSizeEl.value = "50";
                state.searchTerm = "";
                state.pageSize = 50;
                state.pageNumber = 1;
                toggleClearButton();
                loadApplicants();
            });
        }

        if (filterPageSizeEl) {
            filterPageSizeEl.addEventListener("change", function () {
                const parsed = parseInt(this.value, 10);
                state.pageSize = !isNaN(parsed) && parsed > 0 ? parsed : 50;
                state.pageNumber = 1;
                loadApplicants();
            });
        }

        if (btnRetryApplicants) {
            btnRetryApplicants.addEventListener("click", loadApplicants);
        }

        if (btnRefreshApplicants) {
            btnRefreshApplicants.addEventListener("click", loadApplicants);
        }

        if (paginationUlEl) {
            paginationUlEl.addEventListener("click", function (e) {
                const btn = e.target.closest("button[data-page]");
                if (!btn || btn.disabled) return;
                const targetPage = parseInt(btn.getAttribute("data-page"), 10);
                if (!isNaN(targetPage) && targetPage >= 1 && targetPage <= state.totalPages && targetPage !== state.pageNumber) {
                    state.pageNumber = targetPage;
                    loadApplicants();
                }
            });
        }

        if (tbodyEl) {
            tbodyEl.addEventListener("click", function (e) {
                const viewBtn = e.target.closest(".btn-view-applicant");
                if (viewBtn) {
                    const id = parseInt(viewBtn.getAttribute("data-id"), 10);
                    if (!isNaN(id)) openViewModal(id);
                    return;
                }

                const deleteBtn = e.target.closest(".btn-delete-applicant");
                if (deleteBtn) {
                    const id = parseInt(deleteBtn.getAttribute("data-id"), 10);
                    if (!isNaN(id)) openDeleteModal(id);
                }
            });
        }

        // ---------- Delete Modal Helpers & Events ----------
        function openDeleteModal(id) {
            if (!state.permissions.isDelete) {
                showToast("You do not have permission to delete applicants.", true);
                return;
            }
            const item = state.items.find(x => x.id === id);
            if (!item || !deleteModalEl) return;

            state.deleteTargetId = item.id;
            if (deleteTargetNameEl) deleteTargetNameEl.textContent = item.fullName || "Unknown Candidate";
            if (deleteTargetJobEl) deleteTargetJobEl.textContent = item.jobTitle || state.jobPostTitle || "—";
            if (deleteTargetIdEl) deleteTargetIdEl.textContent = `#${item.id}`;

            if (window.bootstrap && window.bootstrap.Modal) {
                window.bootstrap.Modal.getOrCreateInstance(deleteModalEl).show();
            }
        }

        if (btnConfirmDelete) {
            btnConfirmDelete.addEventListener("click", async function () {
                if (!state.permissions.isDelete) {
                    showToast("You do not have permission to delete applicants.", true);
                    return;
                }
                if (!state.deleteTargetId) return;

                btnConfirmDelete.disabled = true;
                if (btnConfirmDeleteText) btnConfirmDeleteText.textContent = "Deleting...";

                try {
                    const res = await apiFetch(`${apiBaseUrl}/api/JobApplicants/${state.deleteTargetId}`, {
                        method: "DELETE"
                    });
                    window.bootstrap.Modal.getOrCreateInstance(deleteModalEl).hide();
                    showToast((res && res.message) || "Applicant deleted successfully.");
                    if (state.items.length === 1 && state.pageNumber > 1) {
                        state.pageNumber -= 1;
                    }
                    loadApplicants();
                } catch (err) {
                    window.bootstrap.Modal.getOrCreateInstance(deleteModalEl).hide();
                    showToast(err.message || "Failed to delete applicant.", true);
                } finally {
                    btnConfirmDelete.disabled = false;
                    if (btnConfirmDeleteText) btnConfirmDeleteText.textContent = "Delete Applicant";
                    state.deleteTargetId = null;
                }
            });
        }

        // ---------- Permissions ----------
        function resolveApplicantPermissions() {
            if (!window.ZamZamPermissions) return;
            window.ZamZamPermissions.resolvePagePermissions({
                controller: "Dashboard",
                action: "JobApplicants",
                apiBaseUrl: apiBaseUrl,
                onChange: function (perms) {
                    state.permissions = {
                        isInsert: Boolean(perms && perms.isInsert),
                        isModify: Boolean(perms && perms.isModify),
                        isDelete: Boolean(perms && perms.isDelete)
                    };
                    if (state.items.length > 0) {
                        renderTableRows(state.items);
                    }
                }
            });
        }

        // ---------- Initial Load ----------
        resolveApplicantPermissions();
        toggleClearButton();
        toggleJobPostClearButton();
        if (paginationNavEl) paginationNavEl.classList.add("d-none");
        if (countSummaryEl) countSummaryEl.textContent = "Showing 0 to 0 of 0 entries";
        setTableViewState("select-job");
    });
})();
