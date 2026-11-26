/**
 * ZamZam Trims (BD) Limited - Employee Tasks (tasks.js)
 * -----------------------------------------------------
 * Populates and displays Employee Tasks (read-only + preview) using:
 * {ApiBaseUrl}/api/EmployeeTask/GetAll?SearchTerm={term}&PageNumber={page}&PageSize={size}
 */

$(function () {
    'use strict';

    // 1. Configuration & DOM Elements
    const $container = $('#employeeTasksPageContainer');
    let apiBaseUrl = ($container.data('api-base-url') || 'https://localhost:7148').replace(/\/+$/, '');

    // Guard against mixed content if client is accessed via HTTPS
    if (window.location.protocol === 'https:' && apiBaseUrl.startsWith('http://localhost:')) {
        apiBaseUrl = apiBaseUrl.replace('http://localhost:', 'https://localhost:');
    }

    const GET_TASKS_URL = `${apiBaseUrl}/api/EmployeeTask/GetAll`;

    // Table & State containers
    const $table = $('#taskTable');
    const $tableBody = $('#taskTableBody');
    const $emptyState = $('#taskEmptyState');
    const $loadingState = $('#taskLoadingState');
    const $noResultsState = $('#taskNoResultsState');
    const $errorState = $('#taskErrorState');
    const $errorMessageText = $('#taskErrorMessageText');
    const $tableCountSummary = $('#taskTableCountSummary');
    const $paginationNav = $('#taskPaginationNav');
    const $paginationUl = $('#taskPaginationUl');

    // Controls
    const $searchInput = $('#taskSearchInput');
    const $searchClearBtn = $('#taskSearchClear');
    const $pageSizeSelect = $('#taskPageSizeSelect');
    const $refreshBtn = $('#btnRefreshTasks');
    const $btnRetry = $('#btnRetryTasks');

    // Modal elements
    const $detailModalEl = $('#taskDetailModal');
    let detailModalInstance = null;
    if ($detailModalEl.length && typeof bootstrap !== 'undefined') {
        detailModalInstance = new bootstrap.Modal($detailModalEl[0]);
    }

    // Toast elements
    const $toast = $('#dashToast');
    const $toastMessage = $('#dashToastMessage');
    let toastTimeout = null;

    // 2. Pagination & State Variables
    let currentPageNumber = 1;
    let currentPageSize = 10;
    let currentSearchTerm = '';
    let currentTotalCount = 0;
    let currentTotalPages = 1;
    let hasPreviousPage = false;
    let hasNextPage = false;
    let currentTasksList = [];
    let isFetching = false;
    let searchDebounceTimer = null;

    // 3. Helper Functions
    function escapeHtml(text) {
        if (text === null || text === undefined) return '';
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function getFullImageUrl(path) {
        if (!path) return '';
        if (path.startsWith('http://') || path.startsWith('https://')) return path;
        const cleanPath = path.startsWith('/') ? path : `/${path}`;
        return `${apiBaseUrl}${cleanPath}`;
    }

    window.handleTaskAvatarError = function (imgEl, initial) {
        const $parent = $(imgEl).parent();
        $(imgEl).remove();
        $parent.html(`
            <div class="employee-avatar-fallback">
                ${escapeHtml(initial || 'E')}
            </div>
        `);
    };

    function formatDateTime(dateStr) {
        if (!dateStr) return '—';
        try {
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return dateStr;
            const datePart = d.toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric'
            });
            const timePart = d.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
            });
            return `${datePart}, ${timePart}`;
        } catch (e) {
            return dateStr;
        }
    }

    function getAuthToken() {
        let token = localStorage.getItem('token') || '';
        if (!token) {
            const cookies = document.cookie.split(';');
            for (let c of cookies) {
                const [key, val] = c.trim().split('=');
                if (key === 'zamzam_token' || key === 'token') {
                    token = decodeURIComponent(val || '');
                    break;
                }
            }
        }
        return token;
    }

    function showToast(message, iconClass = 'bi bi-check-circle-fill text-success') {
        if (!$toast.length) return;
        if (toastTimeout) clearTimeout(toastTimeout);

        $toastMessage.text(message);
        $toast.find('.dash-toast-icon').attr('class', `dash-toast-icon ${iconClass}`);
        $toast.addClass('show');

        toastTimeout = setTimeout(function () {
            $toast.removeClass('show');
        }, 3200);
    }

    function smoothScrollToTable() {
        const cardEl = document.querySelector('.dash-table-card');
        if (cardEl) {
            cardEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    // 4. UI State Display
    function showState(state) {
        $emptyState.addClass('d-none');
        $loadingState.addClass('d-none');
        $noResultsState.addClass('d-none');
        $errorState.addClass('d-none');

        if (state === 'empty') {
            $table.addClass('d-none');
            $paginationNav.addClass('d-none');
            $emptyState.removeClass('d-none');
        } else if (state === 'loading') {
            $loadingState.removeClass('d-none');
        } else if (state === 'no-results') {
            $table.addClass('d-none');
            $paginationNav.addClass('d-none');
            $noResultsState.removeClass('d-none');
        } else if (state === 'error') {
            $table.addClass('d-none');
            $paginationNav.addClass('d-none');
            $errorState.removeClass('d-none');
        } else {
            $table.removeClass('d-none');
            $paginationNav.removeClass('d-none');
        }
    }

    // 5. Fetch Data from API
    function fetchTasks(pageNumber = 1) {
        if (isFetching) return;
        isFetching = true;

        currentPageNumber = pageNumber;
        const searchTerm = ($searchInput.val() || '').trim();
        currentSearchTerm = searchTerm;
        currentPageSize = parseInt($pageSizeSelect.val(), 10) || 10;

        if (searchTerm.length > 0) {
            $searchClearBtn.show();
        } else {
            $searchClearBtn.hide();
        }

        showState('loading');
        $tableBody.empty();
        $refreshBtn.prop('disabled', true);
        $refreshBtn.find('.refresh-icon').addClass('spin-animation');

        const token = getAuthToken();
        const headers = { 'Accept': 'application/json' };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const queryParams = {
            PageNumber: currentPageNumber,
            PageSize: currentPageSize
        };

        if (searchTerm) {
            queryParams.SearchTerm = searchTerm;
        }

        $.ajax({
            url: GET_TASKS_URL,
            type: 'GET',
            data: queryParams,
            dataType: 'json',
            headers: headers,
            cache: false,
            timeout: 15000,
            success: function (response) {
                if (response && response.succeeded !== false && response.data) {
                    const dataObj = response.data;
                    const items = Array.isArray(dataObj.items) ? dataObj.items : (Array.isArray(dataObj) ? dataObj : []);

                    currentTasksList = items;
                    currentTotalCount = dataObj.totalCount ?? items.length;
                    currentTotalPages = dataObj.totalPages ?? Math.max(1, Math.ceil(currentTotalCount / currentPageSize));
                    hasPreviousPage = Boolean(dataObj.hasPreviousPage);
                    hasNextPage = Boolean(dataObj.hasNextPage);

                    renderTaskTable(items);
                    renderPaginationControls();
                } else if (Array.isArray(response)) {
                    currentTasksList = response;
                    currentTotalCount = response.length;
                    currentTotalPages = 1;
                    hasPreviousPage = false;
                    hasNextPage = false;

                    renderTaskTable(response);
                    renderPaginationControls();
                } else {
                    const message = response?.message || 'Unable to retrieve task data.';
                    showError(message);
                }
            },
            error: function (xhr, status, error) {
                console.error('[EmployeeTasks] Fetch error:', status, error, xhr);

                if (xhr.status === 401) {
                    showError('Authentication session expired (401). Please log in to view employee tasks.');
                    showToast('Session expired. Redirecting to login...', 'bi bi-shield-lock-fill text-warning');
                    setTimeout(function () {
                        window.location.href = '/Account/Login';
                    }, 2200);
                    return;
                }

                let msg = `Unable to connect to the EmployeeTask API (${GET_TASKS_URL}). Please verify the backend service is running.`;
                if (xhr.responseJSON && xhr.responseJSON.message) {
                    msg = xhr.responseJSON.message;
                } else if (xhr.statusText && xhr.statusText !== 'error') {
                    msg = `Server Error (${xhr.status}): ${xhr.statusText}`;
                }

                showError(msg);
            },
            complete: function () {
                isFetching = false;
                $loadingState.addClass('d-none');
                $refreshBtn.prop('disabled', false);
                $refreshBtn.find('.refresh-icon').removeClass('spin-animation');
            }
        });
    }

    function showError(message) {
        $errorMessageText.text(message);
        showState('error');
        $tableCountSummary.text('Showing 0 to 0 of 0 entries');
    }

    // 6. Render Table Rows
    function renderTaskTable(items) {
        if (!items || items.length === 0) {
            if (currentSearchTerm.length > 0) {
                showState('no-results');
            } else {
                showState('empty');
            }
            $tableCountSummary.text('Showing 0 to 0 of 0 entries');
            return;
        }

        showState('normal');

        const rowsHtml = items.map((task, index) => {
            const id = task.id ?? (index + 1);
            const empId = task.employeeId ?? '—';
            const empName = escapeHtml(task.employeeName || 'Unknown Employee');
            const initial = (task.employeeName || 'E').trim().charAt(0).toUpperCase();
            const title = escapeHtml(task.title || 'Untitled Task');
            const description = escapeHtml(task.description || '—');
            const scheduledOn = formatDateTime(task.scheduledOn);
            const fullPhotoUrl = getFullImageUrl(task.imagePath);

            const avatarMarkup = fullPhotoUrl
                ? `<img src="${fullPhotoUrl}" alt="${empName}" class="employee-avatar-img" onerror="handleTaskAvatarError(this, '${initial}')" />`
                : `<div class="employee-avatar-fallback">${initial}</div>`;

            return `
                <tr data-task-id="${id}" class="task-row">
                    <td>
                        <span class="dash-id-badge">#${id}</span>
                    </td>
                    <td>
                        <div class="d-flex align-items-center gap-3">
                            <div class="employee-avatar-wrapper btn-view-task" data-task-id="${id}" title="Click to preview task">
                                ${avatarMarkup}
                            </div>
                            <div>
                                <div class="fw-bold text-dark">${empName}</div>
                                <span class="text-muted small">Emp ID: #${empId}</span>
                            </div>
                        </div>
                    </td>
                    <td>
                        <a href="javascript:void(0);" class="task-title-link fw-semibold text-dark text-decoration-none btn-view-task" data-task-id="${id}">
                            ${title}
                        </a>
                    </td>
                    <td>
                        <div class="task-desc-truncate" title="${description}">${description}</div>
                    </td>
                    <td>
                        <span class="text-muted small"><i class="bi bi-calendar-event me-1"></i>${scheduledOn}</span>
                    </td>
                    <td class="text-end">
                        <div class="dash-action-btn-group">
                            <button type="button" class="dash-action-btn btn-view btn-view-task" data-task-id="${id}" title="Preview Task">
                                <i class="bi bi-eye"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        $tableBody.html(rowsHtml);

        const fromCount = (currentPageNumber - 1) * currentPageSize + 1;
        const toCount = Math.min(currentPageNumber * currentPageSize, currentTotalCount);
        $tableCountSummary.text(`Showing ${fromCount} to ${toCount} of ${currentTotalCount} entries`);
    }

    // 7. Render Pagination Controls
    function renderPaginationControls() {
        if (currentTotalCount === 0) {
            $paginationNav.addClass('d-none');
            return;
        }

        $paginationNav.removeClass('d-none');
        let paginationHtml = '';

        const prevDisabled = !hasPreviousPage && currentPageNumber <= 1 ? 'disabled' : '';
        paginationHtml += `
            <li class="page-item ${prevDisabled}" data-action="prev" title="Previous page">
                <button type="button" class="page-link" data-page="${currentPageNumber - 1}" ${prevDisabled ? 'disabled' : ''} aria-label="Previous">
                    <i class="bi bi-chevron-left"></i>
                </button>
            </li>
        `;

        const maxVisibleButtons = 5;
        let startPage = Math.max(1, currentPageNumber - Math.floor(maxVisibleButtons / 2));
        let endPage = Math.min(currentTotalPages, startPage + maxVisibleButtons - 1);

        if (endPage - startPage + 1 < maxVisibleButtons) {
            startPage = Math.max(1, endPage - maxVisibleButtons + 1);
        }

        if (startPage > 1) {
            paginationHtml += `
                <li class="page-item" data-page="1" title="Page 1">
                    <button type="button" class="page-link" data-page="1">1</button>
                </li>
            `;
            if (startPage > 2) {
                paginationHtml += `<li class="page-item disabled"><span class="page-link">&hellip;</span></li>`;
            }
        }

        for (let i = startPage; i <= endPage; i++) {
            const isActive = i === currentPageNumber;
            paginationHtml += `
                <li class="page-item ${isActive ? 'active' : ''}" data-page="${i}" title="Page ${i}">
                    <button type="button" class="page-link" data-page="${i}">${i}</button>
                </li>
            `;
        }

        if (endPage < currentTotalPages) {
            if (endPage < currentTotalPages - 1) {
                paginationHtml += `<li class="page-item disabled"><span class="page-link">&hellip;</span></li>`;
            }
            paginationHtml += `
                <li class="page-item" data-page="${currentTotalPages}" title="Page ${currentTotalPages}">
                    <button type="button" class="page-link" data-page="${currentTotalPages}">${currentTotalPages}</button>
                </li>
            `;
        }

        const nextDisabled = !hasNextPage && currentPageNumber >= currentTotalPages ? 'disabled' : '';
        paginationHtml += `
            <li class="page-item ${nextDisabled}" data-action="next" title="Next page">
                <button type="button" class="page-link" data-page="${currentPageNumber + 1}" ${nextDisabled ? 'disabled' : ''} aria-label="Next">
                    <i class="bi bi-chevron-right"></i>
                </button>
            </li>
        `;

        $paginationUl.html(paginationHtml);
    }

    // 8. Open Task Preview Modal
    function openTaskDetails(taskId) {
        const task = currentTasksList.find(t => String(t.id) === String(taskId));
        if (!task) {
            showToast('Task record not found in loaded dataset.', 'bi bi-exclamation-circle text-warning');
            return;
        }

        $('#modalTaskTitle').text(task.title || 'Task Details');
        $('#modalTaskId').text(`#${task.id}`);
        $('#modalTaskEmployeeSub').text(task.employeeName ? `Assigned to ${task.employeeName}` : 'Assigned Employee');

        $('#modalEmployeeName').text(task.employeeName || '—');
        $('#modalEmployeeId').text(task.employeeId != null ? `#${task.employeeId}` : '—');
        $('#modalScheduledOn').text(formatDateTime(task.scheduledOn));

        $('#modalTaskTitleBody').text(task.title || '—');
        $('#modalTaskDescription').text(task.description || 'No description provided.');

        $('#modalTaskCreatedOn').text(formatDateTime(task.createdOn));
        $('#modalTaskUpdatedOn').text(formatDateTime(task.updatedOn));
        $('#modalTaskCreatedBy').text(task.createdBy != null ? `#${task.createdBy}` : '—');
        $('#modalTaskUpdatedBy').text(task.updatedBy != null ? `#${task.updatedBy}` : '—');

        if (detailModalInstance) {
            detailModalInstance.show();
        } else {
            $detailModalEl.modal('show');
        }
    }

    // 9. Event Listeners
    $searchInput.on('input', function () {
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(function () {
            fetchTasks(1);
        }, 350);
    });

    $searchClearBtn.on('click', function () {
        $searchInput.val('').focus();
        fetchTasks(1);
    });

    $pageSizeSelect.on('change', function () {
        fetchTasks(1);
    });

    $refreshBtn.on('click', function () {
        fetchTasks(currentPageNumber);
        showToast('Refreshing employee tasks...', 'bi bi-arrow-clockwise text-primary');
    });

    $btnRetry.on('click', function () {
        fetchTasks(currentPageNumber);
    });

    $tableBody.on('click', '.btn-view-task', function (e) {
        e.preventDefault();
        const taskId = $(this).data('task-id');
        if (taskId != null) {
            openTaskDetails(taskId);
        }
    });

    $paginationUl.off('click').on('click', '.page-item:not(.disabled)', function (e) {
        e.preventDefault();
        e.stopPropagation();

        const $item = $(this);
        const action = $item.data('action');
        const page = $item.data('page') || $item.find('[data-page]').data('page');

        if (action === 'prev') {
            if (currentPageNumber > 1) {
                fetchTasks(currentPageNumber - 1);
                smoothScrollToTable();
            }
        } else if (action === 'next') {
            if (currentPageNumber < currentTotalPages) {
                fetchTasks(currentPageNumber + 1);
                smoothScrollToTable();
            }
        } else if (page != null) {
            const requestedPage = parseInt(page, 10);
            if (requestedPage >= 1 && requestedPage <= currentTotalPages) {
                fetchTasks(requestedPage);
                smoothScrollToTable();
            }
        }
    });

    // 10. Initial API Call
    fetchTasks(1);
});
