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
        const container = document.getElementById("jobPostPageContainer");
        if (!container) return;

        const apiBaseUrl = normalizeApiBaseUrl(container.getAttribute("data-api-base-url"));

        const state = {
            pageNumber: 1,
            pageSize: 20,
            searchTerm: "",
            items: [],
            totalCount: 0,
            totalPages: 1,
            createFile: null,
            editFile: null,
            deleteTargetId: null,
            permissions: {
                isInsert: false,
                isModify: false,
                isDelete: false
            }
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

        // Poster Viewer Modal elements
        const posterViewerModalEl = document.getElementById("posterViewerModal");
        const posterViewerTitleEl = document.getElementById("posterViewerTitle");
        const posterViewerImgEl = document.getElementById("posterViewerImg");

        // Create Modal elements
        const btnOpenCreateModal = document.getElementById("btnOpenCreateJobPostModal");
        const createModalEl = document.getElementById("createJobPostModal");
        const createFormEl = document.getElementById("createJobPostForm");
        const createAlertEl = document.getElementById("createJobPostAlert");
        const createJobTitleEl = document.getElementById("createJobTitle");
        const createDepartmentIdEl = document.getElementById("createDepartmentId");
        const createEmploymentTypeIdEl = document.getElementById("createEmploymentTypeId");
        const createExperienceEl = document.getElementById("createExperience");
        const createSalaryEl = document.getElementById("createSalary");
        const createJobLocationEl = document.getElementById("createJobLocation");
        const createDeadlineEl = document.getElementById("createApplicationDeadline");
        const createRoleOverviewEl = document.getElementById("createRoleOverview");

        const createPosterInputEl = document.getElementById("createPosterInput");
        const createPosterDropzoneEl = document.getElementById("createPosterDropzone");
        const createPosterPlaceholderEl = document.getElementById("createPosterPlaceholder");
        const createPosterPreviewBoxEl = document.getElementById("createPosterPreviewBox");
        const createPosterPreviewImgEl = document.getElementById("createPosterPreviewImg");
        const btnChangeCreatePoster = document.getElementById("btnChangeCreatePoster");
        const btnRemoveCreatePoster = document.getElementById("btnRemoveCreatePoster");

        const createResponsibilitiesListEl = document.getElementById("createResponsibilitiesList");
        const btnAddResponsibility = document.getElementById("btnAddResponsibility");
        const createQualificationsListEl = document.getElementById("createQualificationsList");
        const btnAddQualification = document.getElementById("btnAddQualification");
        const btnSubmitCreate = document.getElementById("btnSubmitCreateJobPost");
        const btnSubmitCreateText = document.getElementById("btnSubmitCreateJobPostText");

        // Edit Modal elements
        const editModalEl = document.getElementById("editJobPostModal");
        const editFormEl = document.getElementById("editJobPostForm");
        const editAlertEl = document.getElementById("editJobPostAlert");
        const editIdEl = document.getElementById("editJobPostId");
        const editJobTitleEl = document.getElementById("editJobTitle");
        const editDepartmentIdEl = document.getElementById("editDepartmentId");
        const editEmploymentTypeIdEl = document.getElementById("editEmploymentTypeId");
        const editExperienceEl = document.getElementById("editExperience");
        const editSalaryEl = document.getElementById("editSalary");
        const editJobLocationEl = document.getElementById("editJobLocation");
        const editDeadlineEl = document.getElementById("editApplicationDeadline");
        const editRoleOverviewEl = document.getElementById("editRoleOverview");

        const editPosterInputEl = document.getElementById("editPosterInput");
        const editPosterDropzoneEl = document.getElementById("editPosterDropzone");
        const editPosterPlaceholderEl = document.getElementById("editPosterPlaceholder");
        const editPosterPreviewBoxEl = document.getElementById("editPosterPreviewBox");
        const editPosterPreviewImgEl = document.getElementById("editPosterPreviewImg");
        const btnChangeEditPoster = document.getElementById("btnChangeEditPoster");
        const btnRemoveEditPoster = document.getElementById("btnRemoveEditPoster");

        const editResponsibilitiesListEl = document.getElementById("editResponsibilitiesList");
        const btnAddEditResponsibility = document.getElementById("btnAddEditResponsibility");
        const editQualificationsListEl = document.getElementById("editQualificationsList");
        const btnAddEditQualification = document.getElementById("btnAddEditQualification");
        const btnSubmitEdit = document.getElementById("btnSubmitEditJobPost");
        const btnSubmitEditText = document.getElementById("btnSubmitEditJobPostText");

        // Delete Modal elements
        const deleteModalEl = document.getElementById("deleteJobPostModal");
        const deleteTargetTitleEl = document.getElementById("deleteJobPostTargetTitle");
        const deleteTargetDeptEl = document.getElementById("deleteJobPostTargetDept");
        const deleteTargetIdEl = document.getElementById("deleteJobPostTargetId");
        const btnConfirmDelete = document.getElementById("btnConfirmDeleteJobPost");
        const btnConfirmDeleteText = document.getElementById("btnConfirmDeleteJobPostText");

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
                    ? `<img src="${escapeHtml(posterUrl)}" alt="${title}" class="jobpost-thumb clickable btn-view-poster" data-id="${item.id}" title="Click to view poster" onerror="this.style.display='none'; this.nextElementSibling.classList.remove('d-none');" />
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
                                ${state.permissions.isModify ? `
                                <button type="button"
                                        class="btn-action-icon btn-action-edit btn-edit-jobpost"
                                        data-id="${item.id}"
                                        title="Edit Job Post">
                                    <i class="bi bi-pencil-square"></i>
                                </button>
                                ` : ""}
                                ${state.permissions.isDelete ? `
                                <button type="button"
                                        class="btn-action-icon btn-action-delete btn-delete-jobpost"
                                        data-id="${item.id}"
                                        title="Delete Job Post">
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

        function openPosterViewer(id) {
            const item = state.items.find(x => x.id === id);
            if (!item || !posterViewerModalEl || !posterViewerImgEl) return;

            const posterUrl = resolveImageUrl(apiBaseUrl, item.posterPath);
            if (!posterUrl) return;

            if (posterViewerTitleEl) {
                posterViewerTitleEl.textContent = item.jobTitle || "Job Poster";
            }
            posterViewerImgEl.src = posterUrl;

            if (window.bootstrap && window.bootstrap.Modal) {
                window.bootstrap.Modal.getOrCreateInstance(posterViewerModalEl).show();
            }
        }

        if (tbodyEl) {
            tbodyEl.addEventListener("click", function (e) {
                const posterBtn = e.target.closest(".btn-view-poster");
                if (posterBtn) {
                    const id = parseInt(posterBtn.getAttribute("data-id"), 10);
                    if (!isNaN(id)) openPosterViewer(id);
                    return;
                }

                const viewBtn = e.target.closest(".btn-view-jobpost");
                if (viewBtn) {
                    const id = parseInt(viewBtn.getAttribute("data-id"), 10);
                    if (!isNaN(id)) openViewModal(id);
                    return;
                }

                const editBtn = e.target.closest(".btn-edit-jobpost");
                if (editBtn) {
                    const id = parseInt(editBtn.getAttribute("data-id"), 10);
                    if (!isNaN(id)) openEditModal(id);
                    return;
                }

                const deleteBtn = e.target.closest(".btn-delete-jobpost");
                if (deleteBtn) {
                    const id = parseInt(deleteBtn.getAttribute("data-id"), 10);
                    if (!isNaN(id)) openDeleteModal(id);
                }
            });
        }

        // ---------- Create Modal Helpers & Events ----------
        function showFormAlert(el, message) {
            if (!el) return;
            el.textContent = message || "Please check your inputs.";
            el.classList.remove("d-none");
        }

        function hideFormAlert(el) {
            if (!el) return;
            el.textContent = "";
            el.classList.add("d-none");
        }

        function addDynamicRow(containerEl, placeholderText, value = "", order = null) {
            if (!containerEl) return;
            const nextOrder = order !== null ? order : (containerEl.querySelectorAll(".dynamic-item-row").length + 1);
            const row = document.createElement("div");
            row.className = "dynamic-item-row";
            row.innerHTML = `
                <input type="number" class="form-control form-control-sm item-order-input" style="width: 72px;" min="1" value="${nextOrder}" title="Display Order" />
                <input type="text" class="form-control form-control-sm item-desc-input" placeholder="${escapeHtml(placeholderText)}" value="${escapeHtml(value)}" />
                <button type="button" class="btn btn-outline-danger btn-sm px-2 btn-remove-dynamic-row" title="Remove">
                    <i class="bi bi-x-lg"></i>
                </button>
            `;
            containerEl.appendChild(row);
        }

        function collectDynamicItems(containerEl) {
            if (!containerEl) return [];
            const rows = containerEl.querySelectorAll(".dynamic-item-row");
            const list = [];
            rows.forEach((row, idx) => {
                const descEl = row.querySelector(".item-desc-input");
                const orderEl = row.querySelector(".item-order-input");
                const desc = descEl ? descEl.value.trim() : "";
                const order = orderEl ? parseInt(orderEl.value, 10) : (idx + 1);
                if (desc) {
                    list.push({
                        id: 0,
                        description: desc,
                        displayOrder: Number.isFinite(order) && order > 0 ? order : (idx + 1)
                    });
                }
            });
            return list;
        }

        function setupDynamicListEvents(containerEl) {
            if (!containerEl) return;
            containerEl.addEventListener("click", function (e) {
                const removeBtn = e.target.closest(".btn-remove-dynamic-row");
                if (!removeBtn) return;
                const row = removeBtn.closest(".dynamic-item-row");
                if (row && containerEl.querySelectorAll(".dynamic-item-row").length > 1) {
                    row.remove();
                } else if (row) {
                    const descEl = row.querySelector(".item-desc-input");
                    if (descEl) descEl.value = "";
                }
            });
        }

        setupDynamicListEvents(createResponsibilitiesListEl);
        setupDynamicListEvents(createQualificationsListEl);

        if (btnAddResponsibility) {
            btnAddResponsibility.addEventListener("click", function () {
                addDynamicRow(createResponsibilitiesListEl, "Enter responsibility...");
            });
        }

        if (btnAddQualification) {
            btnAddQualification.addEventListener("click", function () {
                addDynamicRow(createQualificationsListEl, "Enter qualification...");
            });
        }

        function clearCreatePoster() {
            state.createFile = null;
            if (createPosterInputEl) createPosterInputEl.value = "";
            if (createPosterPreviewImgEl) createPosterPreviewImgEl.src = "";
            if (createPosterPreviewBoxEl) createPosterPreviewBoxEl.classList.add("d-none");
            if (createPosterPlaceholderEl) createPosterPlaceholderEl.classList.remove("d-none");
        }

        function setCreatePosterFile(file) {
            if (!file) return;
            if (!file.type || !file.type.startsWith("image/")) {
                showFormAlert(createAlertEl, "Please select a valid image file for the poster.");
                return;
            }
            hideFormAlert(createAlertEl);
            state.createFile = file;
            const reader = new FileReader();
            reader.onload = function (ev) {
                if (createPosterPreviewImgEl) createPosterPreviewImgEl.src = ev.target.result;
                if (createPosterPlaceholderEl) createPosterPlaceholderEl.classList.add("d-none");
                if (createPosterPreviewBoxEl) createPosterPreviewBoxEl.classList.remove("d-none");
            };
            reader.readAsDataURL(file);
        }

        function resetCreateForm() {
            hideFormAlert(createAlertEl);
            if (createFormEl) createFormEl.reset();
            if (createDepartmentIdEl) createDepartmentIdEl.value = "";
            if (createEmploymentTypeIdEl) createEmploymentTypeIdEl.value = "";
            clearCreatePoster();
            if (createResponsibilitiesListEl) {
                createResponsibilitiesListEl.innerHTML = "";
                addDynamicRow(createResponsibilitiesListEl, "Enter responsibility...", "", 1);
            }
            if (createQualificationsListEl) {
                createQualificationsListEl.innerHTML = "";
                addDynamicRow(createQualificationsListEl, "Enter qualification...", "", 1);
            }
        }

        async function loadDropdownOptions(endpoint, selectEls, placeholder) {
            const targets = Array.isArray(selectEls) ? selectEls.filter(Boolean) : [selectEls].filter(Boolean);
            if (targets.length === 0) return;

            targets.forEach(sel => {
                sel.innerHTML = `<option value="">Loading...</option>`;
            });

            try {
                const res = await apiFetch(`${apiBaseUrl}${endpoint}`);
                const items = Array.isArray(res && res.data) ? res.data : [];
                let html = `<option value="">${escapeHtml(placeholder)}</option>`;
                html += items.map(item => `<option value="${item.id}">${escapeHtml(item.name || "")}</option>`).join("");
                targets.forEach(sel => {
                    sel.innerHTML = html;
                });
            } catch (err) {
                targets.forEach(sel => {
                    sel.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>`;
                });
                showToast(err.message || `Failed to load ${placeholder.toLowerCase()}.`, true);
            }
        }

        function loadCreateDropdowns() {
            loadDropdownOptions("/api/Dropdown/GetAllDepartment", [createDepartmentIdEl, editDepartmentIdEl], "Select Department");
            loadDropdownOptions("/api/Dropdown/GetAllEmploymentType", [createEmploymentTypeIdEl, editEmploymentTypeIdEl], "Select Employment Type");
        }

        if (btnOpenCreateModal && createModalEl) {
            btnOpenCreateModal.addEventListener("click", function () {
                if (!state.permissions.isInsert) {
                    showToast("You do not have permission to create job posts.", true);
                    return;
                }
                resetCreateForm();
                window.bootstrap.Modal.getOrCreateInstance(createModalEl).show();
            });
        }

        if (createPosterDropzoneEl && createPosterInputEl) {
            createPosterDropzoneEl.addEventListener("click", function (e) {
                if (e.target.closest("#btnChangeCreatePoster") || e.target.closest("#btnRemoveCreatePoster")) return;
                createPosterInputEl.click();
            });

            createPosterDropzoneEl.addEventListener("dragover", function (e) {
                e.preventDefault();
                createPosterDropzoneEl.classList.add("border-primary");
            });

            createPosterDropzoneEl.addEventListener("dragleave", function () {
                createPosterDropzoneEl.classList.remove("border-primary");
            });

            createPosterDropzoneEl.addEventListener("drop", function (e) {
                e.preventDefault();
                createPosterDropzoneEl.classList.remove("border-primary");
                const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
                if (file) setCreatePosterFile(file);
            });
        }

        if (createPosterInputEl) {
            createPosterInputEl.addEventListener("change", function () {
                const file = createPosterInputEl.files && createPosterInputEl.files[0];
                if (file) setCreatePosterFile(file);
            });
        }

        if (btnChangeCreatePoster && createPosterInputEl) {
            btnChangeCreatePoster.addEventListener("click", function (e) {
                e.stopPropagation();
                createPosterInputEl.click();
            });
        }

        if (btnRemoveCreatePoster) {
            btnRemoveCreatePoster.addEventListener("click", function (e) {
                e.stopPropagation();
                clearCreatePoster();
            });
        }

        if (createFormEl) {
            createFormEl.addEventListener("submit", async function (e) {
                e.preventDefault();
                if (!state.permissions.isInsert) {
                    showToast("You do not have permission to create job posts.", true);
                    return;
                }
                hideFormAlert(createAlertEl);

                const jobTitle = (createJobTitleEl.value || "").trim();
                const departmentId = parseInt(createDepartmentIdEl.value, 10);
                const employmentTypeId = parseInt(createEmploymentTypeIdEl.value, 10);
                const experience = (createExperienceEl.value || "").trim();
                const salary = (createSalaryEl.value || "").trim();
                const jobLocation = (createJobLocationEl.value || "").trim();
                const deadlineRaw = (createDeadlineEl.value || "").trim();
                const roleOverview = (createRoleOverviewEl.value || "").trim();
                const responsibilities = collectDynamicItems(createResponsibilitiesListEl);
                const qualifications = collectDynamicItems(createQualificationsListEl);

                if (!jobTitle) {
                    showFormAlert(createAlertEl, "Job Title is required.");
                    return;
                }
                if (!Number.isFinite(departmentId) || departmentId <= 0) {
                    showFormAlert(createAlertEl, "Please select a Department.");
                    return;
                }
                if (!Number.isFinite(employmentTypeId) || employmentTypeId <= 0) {
                    showFormAlert(createAlertEl, "Please select an Employment Type.");
                    return;
                }
                if (!experience) {
                    showFormAlert(createAlertEl, "Experience is required.");
                    return;
                }
                if (!salary) {
                    showFormAlert(createAlertEl, "Salary is required.");
                    return;
                }
                if (!jobLocation) {
                    showFormAlert(createAlertEl, "Job Location is required.");
                    return;
                }
                if (!deadlineRaw) {
                    showFormAlert(createAlertEl, "Application Deadline is required.");
                    return;
                }
                const deadlineDate = new Date(deadlineRaw);
                if (isNaN(deadlineDate.getTime())) {
                    showFormAlert(createAlertEl, "Please enter a valid Application Deadline.");
                    return;
                }
                if (!roleOverview) {
                    showFormAlert(createAlertEl, "Role Overview is required.");
                    return;
                }

                const formData = new FormData();
                formData.append("Id", "0");
                formData.append("JobTitle", jobTitle);
                formData.append("DepartmentId", String(departmentId));
                formData.append("EmploymentTypeId", String(employmentTypeId));
                formData.append("Experience", experience);
                formData.append("Salary", salary);
                formData.append("JobLocation", jobLocation);
                formData.append("ApplicationDeadline", deadlineDate.toISOString());
                formData.append("RoleOverview", roleOverview);

                if (state.createFile) {
                    formData.append("Poster", state.createFile);
                }

                responsibilities.forEach(item => {
                    formData.append("JobResponsibilities", JSON.stringify(item));
                });
                formData.append("JobResponsibilitiesJson", JSON.stringify(responsibilities));

                qualifications.forEach(item => {
                    formData.append("JobQualifications", JSON.stringify(item));
                });
                formData.append("JobQualificationsJson", JSON.stringify(qualifications));

                btnSubmitCreate.disabled = true;
                if (btnSubmitCreateText) btnSubmitCreateText.textContent = "Saving...";

                try {
                    const res = await apiFetch(`${apiBaseUrl}/api/JobPosts`, {
                        method: "POST",
                        body: formData
                    });
                    window.bootstrap.Modal.getOrCreateInstance(createModalEl).hide();
                    showToast((res && res.message) || "Job post created successfully.");
                    state.pageNumber = 1;
                    loadJobPosts();
                } catch (err) {
                    const msg = err.message || "Failed to create job post.";
                    showFormAlert(createAlertEl, msg);
                    showToast(msg, true);
                } finally {
                    btnSubmitCreate.disabled = false;
                    if (btnSubmitCreateText) btnSubmitCreateText.textContent = "Save Job Post";
                }
            });
        }

        // ---------- Edit Modal Helpers & Events ----------
        setupDynamicListEvents(editResponsibilitiesListEl);
        setupDynamicListEvents(editQualificationsListEl);

        if (btnAddEditResponsibility) {
            btnAddEditResponsibility.addEventListener("click", function () {
                addDynamicRow(editResponsibilitiesListEl, "Enter responsibility...");
            });
        }

        if (btnAddEditQualification) {
            btnAddEditQualification.addEventListener("click", function () {
                addDynamicRow(editQualificationsListEl, "Enter qualification...");
            });
        }

        function clearNewEditPoster(existingPosterUrl = "") {
            state.editFile = null;
            if (editPosterInputEl) editPosterInputEl.value = "";
            if (existingPosterUrl) {
                if (editPosterPreviewImgEl) editPosterPreviewImgEl.src = existingPosterUrl;
                if (editPosterPlaceholderEl) editPosterPlaceholderEl.classList.add("d-none");
                if (editPosterPreviewBoxEl) editPosterPreviewBoxEl.classList.remove("d-none");
            } else {
                if (editPosterPreviewImgEl) editPosterPreviewImgEl.src = "";
                if (editPosterPreviewBoxEl) editPosterPreviewBoxEl.classList.add("d-none");
                if (editPosterPlaceholderEl) editPosterPlaceholderEl.classList.remove("d-none");
            }
        }

        function setEditPosterFile(file) {
            if (!file) return;
            if (!file.type || !file.type.startsWith("image/")) {
                showFormAlert(editAlertEl, "Please select a valid image file for the poster.");
                return;
            }
            hideFormAlert(editAlertEl);
            state.editFile = file;
            const reader = new FileReader();
            reader.onload = function (ev) {
                if (editPosterPreviewImgEl) editPosterPreviewImgEl.src = ev.target.result;
                if (editPosterPlaceholderEl) editPosterPlaceholderEl.classList.add("d-none");
                if (editPosterPreviewBoxEl) editPosterPreviewBoxEl.classList.remove("d-none");
            };
            reader.readAsDataURL(file);
        }

        function formatDateInputValue(isoString) {
            if (!isoString) return "";
            const d = new Date(isoString);
            if (isNaN(d.getTime())) return "";
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, "0");
            const dd = String(d.getDate()).padStart(2, "0");
            return `${yyyy}-${mm}-${dd}`;
        }

        function openEditModal(id) {
            if (!state.permissions.isModify) {
                showToast("You do not have permission to update job posts.", true);
                return;
            }
            const item = state.items.find(x => x.id === id);
            if (!item || !editModalEl) return;

            hideFormAlert(editAlertEl);
            if (editIdEl) editIdEl.value = String(item.id);
            if (editJobTitleEl) editJobTitleEl.value = item.jobTitle || "";
            if (editDepartmentIdEl) editDepartmentIdEl.value = item.departmentId ? String(item.departmentId) : "";
            if (editEmploymentTypeIdEl) editEmploymentTypeIdEl.value = item.employmentTypeId ? String(item.employmentTypeId) : "";
            if (editExperienceEl) editExperienceEl.value = item.experience || "";
            if (editSalaryEl) editSalaryEl.value = item.salary || "";
            if (editJobLocationEl) editJobLocationEl.value = item.jobLocation || "";
            if (editDeadlineEl) editDeadlineEl.value = formatDateInputValue(item.applicationDeadline);
            if (editRoleOverviewEl) editRoleOverviewEl.value = item.roleOverview || "";

            const existingPosterUrl = resolveImageUrl(apiBaseUrl, item.posterPath);
            editModalEl.dataset.existingPosterUrl = existingPosterUrl || "";
            clearNewEditPoster(existingPosterUrl);

            if (editResponsibilitiesListEl) {
                editResponsibilitiesListEl.innerHTML = "";
                const respList = Array.isArray(item.jobResponsibilities)
                    ? [...item.jobResponsibilities].sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0))
                    : [];
                if (respList.length > 0) {
                    respList.forEach((r, idx) => addDynamicRow(editResponsibilitiesListEl, "Enter responsibility...", r.description || "", r.displayOrder || (idx + 1)));
                } else {
                    addDynamicRow(editResponsibilitiesListEl, "Enter responsibility...", "", 1);
                }
            }

            if (editQualificationsListEl) {
                editQualificationsListEl.innerHTML = "";
                const qualList = Array.isArray(item.jobQualifications)
                    ? [...item.jobQualifications].sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0))
                    : [];
                if (qualList.length > 0) {
                    qualList.forEach((q, idx) => addDynamicRow(editQualificationsListEl, "Enter qualification...", q.description || "", q.displayOrder || (idx + 1)));
                } else {
                    addDynamicRow(editQualificationsListEl, "Enter qualification...", "", 1);
                }
            }

            if (window.bootstrap && window.bootstrap.Modal) {
                window.bootstrap.Modal.getOrCreateInstance(editModalEl).show();
            }
        }

        if (editPosterDropzoneEl && editPosterInputEl) {
            editPosterDropzoneEl.addEventListener("click", function (e) {
                if (e.target.closest("#btnChangeEditPoster") || e.target.closest("#btnRemoveEditPoster")) return;
                editPosterInputEl.click();
            });

            editPosterDropzoneEl.addEventListener("dragover", function (e) {
                e.preventDefault();
                editPosterDropzoneEl.classList.add("border-primary");
            });

            editPosterDropzoneEl.addEventListener("dragleave", function () {
                editPosterDropzoneEl.classList.remove("border-primary");
            });

            editPosterDropzoneEl.addEventListener("drop", function (e) {
                e.preventDefault();
                editPosterDropzoneEl.classList.remove("border-primary");
                const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
                if (file) setEditPosterFile(file);
            });
        }

        if (editPosterInputEl) {
            editPosterInputEl.addEventListener("change", function () {
                const file = editPosterInputEl.files && editPosterInputEl.files[0];
                if (file) setEditPosterFile(file);
            });
        }

        if (btnChangeEditPoster && editPosterInputEl) {
            btnChangeEditPoster.addEventListener("click", function (e) {
                e.stopPropagation();
                editPosterInputEl.click();
            });
        }

        if (btnRemoveEditPoster) {
            btnRemoveEditPoster.addEventListener("click", function (e) {
                e.stopPropagation();
                const existingUrl = (editModalEl && editModalEl.dataset.existingPosterUrl) || "";
                clearNewEditPoster(existingUrl);
            });
        }

        if (editFormEl) {
            editFormEl.addEventListener("submit", async function (e) {
                e.preventDefault();
                if (!state.permissions.isModify) {
                    showToast("You do not have permission to update job posts.", true);
                    return;
                }
                hideFormAlert(editAlertEl);

                const id = parseInt(editIdEl.value, 10);
                const jobTitle = (editJobTitleEl.value || "").trim();
                const departmentId = parseInt(editDepartmentIdEl.value, 10);
                const employmentTypeId = parseInt(editEmploymentTypeIdEl.value, 10);
                const experience = (editExperienceEl.value || "").trim();
                const salary = (editSalaryEl.value || "").trim();
                const jobLocation = (editJobLocationEl.value || "").trim();
                const deadlineRaw = (editDeadlineEl.value || "").trim();
                const roleOverview = (editRoleOverviewEl.value || "").trim();
                const responsibilities = collectDynamicItems(editResponsibilitiesListEl);
                const qualifications = collectDynamicItems(editQualificationsListEl);

                if (!Number.isFinite(id) || id <= 0) {
                    showFormAlert(editAlertEl, "Invalid Job Post ID.");
                    return;
                }
                if (!jobTitle) {
                    showFormAlert(editAlertEl, "Job Title is required.");
                    return;
                }
                if (!Number.isFinite(departmentId) || departmentId <= 0) {
                    showFormAlert(editAlertEl, "Please select a Department.");
                    return;
                }
                if (!Number.isFinite(employmentTypeId) || employmentTypeId <= 0) {
                    showFormAlert(editAlertEl, "Please select an Employment Type.");
                    return;
                }
                if (!experience) {
                    showFormAlert(editAlertEl, "Experience is required.");
                    return;
                }
                if (!salary) {
                    showFormAlert(editAlertEl, "Salary is required.");
                    return;
                }
                if (!jobLocation) {
                    showFormAlert(editAlertEl, "Job Location is required.");
                    return;
                }
                if (!deadlineRaw) {
                    showFormAlert(editAlertEl, "Application Deadline is required.");
                    return;
                }
                const deadlineDate = new Date(deadlineRaw);
                if (isNaN(deadlineDate.getTime())) {
                    showFormAlert(editAlertEl, "Please enter a valid Application Deadline.");
                    return;
                }
                if (!roleOverview) {
                    showFormAlert(editAlertEl, "Role Overview is required.");
                    return;
                }

                const formData = new FormData();
                formData.append("Id", String(id));
                formData.append("JobTitle", jobTitle);
                formData.append("DepartmentId", String(departmentId));
                formData.append("EmploymentTypeId", String(employmentTypeId));
                formData.append("Experience", experience);
                formData.append("Salary", salary);
                formData.append("JobLocation", jobLocation);
                formData.append("ApplicationDeadline", deadlineDate.toISOString());
                formData.append("RoleOverview", roleOverview);

                if (state.editFile) {
                    formData.append("Poster", state.editFile);
                }

                responsibilities.forEach(item => {
                    formData.append("JobResponsibilities", JSON.stringify(item));
                });
                formData.append("JobResponsibilitiesJson", JSON.stringify(responsibilities));

                qualifications.forEach(item => {
                    formData.append("JobQualifications", JSON.stringify(item));
                });
                formData.append("JobQualificationsJson", JSON.stringify(qualifications));

                btnSubmitEdit.disabled = true;
                if (btnSubmitEditText) btnSubmitEditText.textContent = "Updating...";

                try {
                    const res = await apiFetch(`${apiBaseUrl}/api/JobPosts`, {
                        method: "PUT",
                        body: formData
                    });
                    window.bootstrap.Modal.getOrCreateInstance(editModalEl).hide();
                    showToast((res && res.message) || "Job post updated successfully.");
                    loadJobPosts();
                } catch (err) {
                    const msg = err.message || "Failed to update job post.";
                    showFormAlert(editAlertEl, msg);
                    showToast(msg, true);
                } finally {
                    btnSubmitEdit.disabled = false;
                    if (btnSubmitEditText) btnSubmitEditText.textContent = "Update Job Post";
                }
            });
        }

        // ---------- Delete Modal Helpers & Events ----------
        function openDeleteModal(id) {
            if (!state.permissions.isDelete) {
                showToast("You do not have permission to delete job posts.", true);
                return;
            }
            const item = state.items.find(x => x.id === id);
            if (!item || !deleteModalEl) return;

            state.deleteTargetId = item.id;
            if (deleteTargetTitleEl) deleteTargetTitleEl.textContent = item.jobTitle || "Untitled Position";
            if (deleteTargetDeptEl) deleteTargetDeptEl.textContent = `${item.departmentName || "General"} • ${item.employmentTypeName || "Full-Time"}`;
            if (deleteTargetIdEl) deleteTargetIdEl.textContent = `#${item.id}`;

            if (window.bootstrap && window.bootstrap.Modal) {
                window.bootstrap.Modal.getOrCreateInstance(deleteModalEl).show();
            }
        }

        if (btnConfirmDelete) {
            btnConfirmDelete.addEventListener("click", async function () {
                if (!state.permissions.isDelete) {
                    showToast("You do not have permission to delete job posts.", true);
                    return;
                }
                if (!state.deleteTargetId) return;

                btnConfirmDelete.disabled = true;
                if (btnConfirmDeleteText) btnConfirmDeleteText.textContent = "Deleting...";

                try {
                    const res = await apiFetch(`${apiBaseUrl}/api/JobPosts/${state.deleteTargetId}`, {
                        method: "DELETE"
                    });
                    window.bootstrap.Modal.getOrCreateInstance(deleteModalEl).hide();
                    showToast((res && res.message) || "Job post deleted successfully.");
                    if (state.items.length === 1 && state.pageNumber > 1) {
                        state.pageNumber -= 1;
                    }
                    loadJobPosts();
                } catch (err) {
                    window.bootstrap.Modal.getOrCreateInstance(deleteModalEl).hide();
                    showToast(err.message || "Failed to delete job post.", true);
                } finally {
                    btnConfirmDelete.disabled = false;
                    if (btnConfirmDeleteText) btnConfirmDeleteText.textContent = "Delete Job Post";
                    state.deleteTargetId = null;
                }
            });
        }

        // ---------- Permissions ----------
        function applyActionPermissions() {
            if (window.ZamZamPermissions) {
                window.ZamZamPermissions.toggleButtonVisibility("#btnOpenCreateJobPostModal", state.permissions.isInsert);
            }
        }

        function resolveJobPostPermissions() {
            if (!window.ZamZamPermissions) return;
            window.ZamZamPermissions.resolvePagePermissions({
                controller: "Dashboard",
                action: "JobPosts",
                apiBaseUrl: apiBaseUrl,
                onChange: function (perms) {
                    state.permissions = {
                        isInsert: Boolean(perms && perms.isInsert),
                        isModify: Boolean(perms && perms.isModify),
                        isDelete: Boolean(perms && perms.isDelete)
                    };
                    applyActionPermissions();
                    if (state.items.length > 0) {
                        renderTableRows(state.items);
                    }
                }
            });
        }

        // Initial load
        resolveJobPostPermissions();
        loadCreateDropdowns();
        toggleClearButton();
        loadJobPosts();
    });
})();
