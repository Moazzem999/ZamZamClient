/**
 * ZamZam Trims (BD) Limited - Settings SecurityManus Management (security-manus.js)
 * ---------------------------------------------------------------------------------
 * Handles fetching, searching, pagination, and viewing security menus.
 * API Endpoint:
 *   GET {ApiBaseUrl}/api/SecurityManu/GetAll?SearchTerm={term}&PageNumber={page}&PageSize={size}
 *   Note: All query parameters are optional.
 */

$(function () {
    'use strict';

    // 1. Configuration & DOM Elements
    const $container = $('#securityManusPageContainer');
    let apiBaseUrl = ($container.data('api-base-url') || 'https://localhost:7148').replace(/\/+$/, '');

    // Mixed content safeguard
    if (window.location.protocol === 'https:' && apiBaseUrl.startsWith('http://localhost:')) {
        apiBaseUrl = apiBaseUrl.replace('http://localhost:', 'https://localhost:');
    }

    const GET_ALL_URL = `${apiBaseUrl}/api/SecurityManu/GetAll`;
    const GET_ALL_PARENT_MENUS_URL = `${apiBaseUrl}/api/SecurityManu/GetAllParentMenus`;
    const BASE_SECMANU_URL = `${apiBaseUrl}/api/SecurityManu`;

    // Table & States
    const $table = $('#secManuTable');
    const $tableBody = $('#secManuTableBody');
    const $emptyState = $('#tableEmptyState');
    const $loadingState = $('#tableLoadingState');
    const $noResultsState = $('#tableNoResultsState');
    const $errorState = $('#tableErrorState');
    const $errorMessageText = $('#errorMessageText');
    const $tableCountSummary = $('#tableCountSummary');
    const $paginationNav = $('#secManuPaginationNav');
    const $paginationUl = $('#secManuPaginationUl');

    // Controls
    const $searchInput = $('#searchSecManuInput');
    const $searchClearBtn = $('#searchClearBtn');
    const $btnSearchSubmit = $('#btnSearchSubmit');
    const $pageSizeFilter = $('#filterPageSize');
    const $btnResetFilters = $('#btnResetFilters');
    const $btnRetry = $('#btnRetrySecManu');

    // Create Modal
    const $createModalEl = $('#createSecManuModal');
    let createModalInstance = null;
    if ($createModalEl.length && typeof bootstrap !== 'undefined') {
        createModalInstance = new bootstrap.Modal($createModalEl[0]);
    }

    const $btnOpenCreate = $('#btnOpenCreateSecManuModal');
    const $createForm = $('#createSecManuForm');
    const $createAlert = $('#createSecManuAlert');
    const $createParentManuId = $('#createParentManuId');
    const $createParentMenuSearch = $('#createParentMenuSearch');
    const $clearCreateParentMenu = $('#clearCreateParentMenu');
    const $createParentMenuDropdown = $('#createParentMenuDropdown');
    const $createManuName = $('#createManuName');
    const $createControllerName = $('#createControllerName');
    const $createActionName = $('#createActionName');
    const $createIcon = $('#createIcon');
    const $createIconPreview = $('#createIconPreview');
    const $createSort = $('#createSort');
    const $btnSubmitCreate = $('#btnSubmitCreateSecManu');
    const $btnSubmitCreateText = $('#btnSubmitCreateText');

    // Edit Modal
    const $editModalEl = $('#editSecManuModal');
    let editModalInstance = null;
    if ($editModalEl.length && typeof bootstrap !== 'undefined') {
        editModalInstance = new bootstrap.Modal($editModalEl[0]);
    }

    const $editForm = $('#editSecManuForm');
    const $editAlert = $('#editSecManuAlert');
    const $editId = $('#editSecManuId');
    const $editParentManuId = $('#editParentManuId');
    const $editParentMenuSearch = $('#editParentMenuSearch');
    const $clearEditParentMenu = $('#clearEditParentMenu');
    const $editManuName = $('#editManuName');
    const $editControllerName = $('#editControllerName');
    const $editActionName = $('#editActionName');
    const $editIcon = $('#editIcon');
    const $editIconPreview = $('#editIconPreview');
    const $editSort = $('#editSort');
    const $btnSubmitEdit = $('#btnSubmitEditSecManu');
    const $btnSubmitEditText = $('#btnSubmitEditText');

    // View Modal
    const $viewModalEl = $('#viewSecManuModal');
    let viewModalInstance = null;
    if ($viewModalEl.length && typeof bootstrap !== 'undefined') {
        viewModalInstance = new bootstrap.Modal($viewModalEl[0]);
    }

    // Delete Modal & Toast
    const $deleteModalEl = $('#deleteSecManuModal');
    let deleteModalInstance = null;
    if ($deleteModalEl.length && typeof bootstrap !== 'undefined') {
        deleteModalInstance = new bootstrap.Modal($deleteModalEl[0]);
    }

    const $btnConfirmDelete = $('#btnConfirmDeleteSecManu');
    const $btnConfirmDeleteText = $('#btnConfirmDeleteText');

    const $toastEl = $('#dashToast');
    let toastInstance = null;
    if ($toastEl.length && typeof bootstrap !== 'undefined') {
        toastInstance = new bootstrap.Toast($toastEl[0], { delay: 3500 });
    }
    const $toastMessage = $('#dashToastMessage');

    // State Variables
    let currentPageNumber = 1;
    let currentPageSize = 100;
    let currentSearchTerm = '';
    let searchDebounceTimer = null;
    let allFetchedItems = [];
    let currentTotalCount = 0;
    let currentTotalPages = 1;
    let hasPreviousPage = false;
    let hasNextPage = false;
    let isFetching = false;
    let pendingDeleteId = null;
    let parentMenusList = [];
    const expandedParentIds = new Set();
    let filteredParentMenus = [];
    let highlightedParentIndex = -1;

    // 2. Helper Utilities
    function getAuthToken() {
        let token = localStorage.getItem('token') || localStorage.getItem('zamzam_token');
        if (!token) {
            const cookies = document.cookie ? document.cookie.split(';') : [];
            for (const c of cookies) {
                const [key, val] = c.trim().split('=');
                if (key === 'zamzam_token' || key === 'token') {
                    token = decodeURIComponent(val || '');
                    break;
                }
            }
        }
        return token;
    }

    function escapeHtml(text) {
        if (text === null || text === undefined) return '';
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function sanitizeIconClass(iconClass) {
        if (!iconClass || typeof iconClass !== 'string') return 'bi bi-menu-button-wide';
        const cleaned = iconClass.replace(/[^a-zA-Z0-9\s\-_]/g, '').trim();
        return cleaned || 'bi bi-menu-button-wide';
    }

    function formatDateTime(dateStr) {
        if (!dateStr) return '-';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return escapeHtml(dateStr);
        return d.toLocaleString();
    }

    function showToast(message, isSuccess = true) {
        if (!toastInstance) return;
        $toastMessage.text(message);
        const $icon = $toastEl.find('.dash-toast-icon');
        if (isSuccess) {
            $icon.attr('class', 'bi bi-check-circle-fill text-success fs-5 dash-toast-icon');
        } else {
            $icon.attr('class', 'bi bi-exclamation-triangle-fill text-danger fs-5 dash-toast-icon');
        }
        toastInstance.show();
    }

    function showState(state) {
        $loadingState.addClass('d-none');
        $emptyState.addClass('d-none');
        $noResultsState.addClass('d-none');
        $errorState.addClass('d-none');
        $table.removeClass('d-none');
        $paginationNav.removeClass('d-none');

        switch (state) {
            case 'loading':
                $table.addClass('d-none');
                $loadingState.removeClass('d-none');
                break;
            case 'empty':
                $table.addClass('d-none');
                $emptyState.removeClass('d-none');
                $paginationNav.addClass('d-none');
                break;
            case 'no-results':
                $table.addClass('d-none');
                $noResultsState.removeClass('d-none');
                $paginationNav.addClass('d-none');
                break;
            case 'error':
                $table.addClass('d-none');
                $errorState.removeClass('d-none');
                $paginationNav.addClass('d-none');
                break;
            case 'normal':
            default:
                break;
        }
    }

    // 3. Load SecurityManus from API
    function loadSecurityManus() {
        if (isFetching) return;
        isFetching = true;

        showState('loading');
        $tableBody.empty();

        const token = getAuthToken();
        const headers = { 'Accept': 'application/json' };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        // All query parameters are optional
        const queryParams = {};
        if (currentPageNumber) {
            queryParams.PageNumber = currentPageNumber;
        }
        if (currentPageSize) {
            queryParams.PageSize = currentPageSize;
        }
        if (currentSearchTerm && currentSearchTerm.trim() !== '') {
            queryParams.SearchTerm = currentSearchTerm.trim();
        }

        $.ajax({
            url: GET_ALL_URL,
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

                    allFetchedItems = items;
                    currentTotalCount = dataObj.totalCount != null ? dataObj.totalCount : items.length;
                    currentTotalPages = dataObj.totalPages != null ? dataObj.totalPages : Math.max(1, Math.ceil(currentTotalCount / currentPageSize));
                    hasPreviousPage = dataObj.hasPreviousPage != null ? Boolean(dataObj.hasPreviousPage) : (currentPageNumber > 1);
                    hasNextPage = dataObj.hasNextPage != null ? Boolean(dataObj.hasNextPage) : (currentPageNumber < currentTotalPages);

                    if (items.length === 0) {
                        showState(currentSearchTerm && currentSearchTerm.trim() !== '' ? 'no-results' : 'empty');
                        $tableCountSummary.text('Showing 0 to 0 of 0 entries');
                        renderPaginationControls();
                    } else {
                        showState('normal');
                        renderTable(items);
                        renderPaginationControls();
                    }
                } else if (Array.isArray(response)) {
                    allFetchedItems = response;
                    currentTotalCount = response.length;
                    currentTotalPages = Math.max(1, Math.ceil(currentTotalCount / currentPageSize));
                    hasPreviousPage = currentPageNumber > 1;
                    hasNextPage = currentPageNumber < currentTotalPages;

                    if (response.length === 0) {
                        showState(currentSearchTerm ? 'no-results' : 'empty');
                        $tableCountSummary.text('Showing 0 to 0 of 0 entries');
                    } else {
                        showState('normal');
                        renderTable(response);
                        renderPaginationControls();
                    }
                } else {
                    showState('empty');
                    $tableCountSummary.text('Showing 0 to 0 of 0 entries');
                }
            },
            error: function (xhr, status, error) {
                console.error('[SecurityManus] Load error:', status, error, xhr);
                let msg = 'Failed to fetch security menus from the server. Please verify your connection or API status.';
                if (xhr.status === 401) {
                    msg = 'Session expired or unauthorized. Please re-login to access SecurityManus.';
                } else if (xhr.responseJSON && xhr.responseJSON.message) {
                    msg = xhr.responseJSON.message;
                }
                $errorMessageText.text(msg);
                showState('error');
            },
            complete: function () {
                isFetching = false;
            }
        });
    }

    // 4. Render Table Rows
    function buildRowHtml(item, options) {
        const opts = options || {};
        const safeName = escapeHtml(item.manuName || 'Unnamed Menu');
        const safeIcon = sanitizeIconClass(item.icon);
        const isParentRow = item.parentManuId === null || item.parentManuId === undefined;
        const childCount = opts.childCount || 0;
        const isCollapsed = opts.isCollapsed || false;
        const isHiddenChild = opts.isHiddenChild || false;

        const parentHtml = item.parentManuName
            ? `<span class="secmanu-parent-badge"><i class="bi bi-diagram-2"></i> ${escapeHtml(item.parentManuName)}</span>`
            : '';

        const controller = item.controllerName ? escapeHtml(item.controllerName) : '';
        const action = item.actionName ? escapeHtml(item.actionName) : '';
        let routeHtml = '';
        if (controller || action) {
            routeHtml = `<span class="secmanu-route-pill">${controller || '-'}/${action || '-'}</span>`;
        }

        const sortVal = item.sort != null ? escapeHtml(item.sort) : '-';

        const rowClasses = [];
        if (isParentRow) {
            rowClasses.push('secmanu-parent-row');
            if (childCount > 0) {
                rowClasses.push('is-collapsible');
                if (isCollapsed) rowClasses.push('is-collapsed');
            }
        } else if (opts.isGroupedChild) {
            rowClasses.push('secmanu-child-row');
        }

        const toggleBtnHtml = (isParentRow && childCount > 0)
            ? `<button type="button" class="secmanu-collapse-btn" data-parent-id="${item.id}" title="Toggle submenus" aria-expanded="${isCollapsed ? 'false' : 'true'}">
                   <i class="bi bi-chevron-down"></i>
               </button>`
            : '';

        const childCountBadgeHtml = (isParentRow && childCount > 0)
            ? `<span class="secmanu-child-count-badge">${childCount} ${childCount === 1 ? 'submenu' : 'submenus'}</span>`
            : '';

        const parentAttr = (!isParentRow && opts.isGroupedChild)
            ? `data-parent-id="${item.parentManuId}"`
            : '';

        const displayStyle = isHiddenChild ? 'style="display: none;"' : '';

        return `
            <tr data-id="${item.id}" ${parentAttr} class="${rowClasses.join(' ')}" ${displayStyle}>
                <td>
                    <span class="secmanu-id-pill">#${item.id}</span>
                </td>
                <td>
                    <div class="d-flex align-items-center gap-2">
                        ${toggleBtnHtml}
                        <div class="secmanu-icon-avatar">
                            <i class="${safeIcon}"></i>
                        </div>
                        <div class="d-flex align-items-center flex-wrap">
                            <h6 class="secmanu-name-text mb-0">${safeName}</h6>
                            ${childCountBadgeHtml}
                        </div>
                    </div>
                </td>
                <td>${parentHtml}</td>
                <td>${routeHtml}</td>
                <td class="text-center fw-semibold">${sortVal}</td>
                <td class="text-end">
                    <div class="secmanu-actions-group">
                        <button type="button"
                                class="btn-action-icon btn-action-view btn-view-secmanu"
                                data-id="${item.id}"
                                title="View Menu Details">
                            <i class="bi bi-eye"></i>
                        </button>
                        <button type="button"
                                class="btn-action-icon btn-action-edit btn-edit-secmanu"
                                data-id="${item.id}"
                                title="Update Menu">
                            <i class="bi bi-pencil-square"></i>
                        </button>
                        <button type="button"
                                class="btn-action-icon btn-action-delete btn-delete-secmanu"
                                data-id="${item.id}"
                                title="Delete Menu">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }

    function renderTable(items) {
        $tableBody.empty();

        const parentIdsOnPage = new Set();
        const childrenByParentId = {};

        items.forEach(function (item) {
            if (item.parentManuId === null || item.parentManuId === undefined) {
                parentIdsOnPage.add(item.id);
            }
        });

        items.forEach(function (item) {
            if (item.parentManuId !== null && item.parentManuId !== undefined && parentIdsOnPage.has(item.parentManuId)) {
                if (!childrenByParentId[item.parentManuId]) {
                    childrenByParentId[item.parentManuId] = [];
                }
                childrenByParentId[item.parentManuId].push(item);
            }
        });

        items.forEach(function (item) {
            const isParentRow = item.parentManuId === null || item.parentManuId === undefined;
            if (isParentRow) {
                const children = childrenByParentId[item.id] || [];
                const isExpanded = expandedParentIds.has(item.id);
                const isCollapsed = !isExpanded;
                $tableBody.append(buildRowHtml(item, {
                    childCount: children.length,
                    isCollapsed: isCollapsed
                }));

                children.forEach(function (child) {
                    $tableBody.append(buildRowHtml(child, {
                        isGroupedChild: true,
                        isHiddenChild: isCollapsed
                    }));
                });
            } else if (!parentIdsOnPage.has(item.parentManuId)) {
                // Orphan child row on this page (e.g. from search/pagination): keep visible
                $tableBody.append(buildRowHtml(item));
            }
        });

        // Summary text in footer
        if (currentTotalCount === 0) {
            $tableCountSummary.text('Showing 0 to 0 of 0 entries');
        } else {
            const fromCount = (currentPageNumber - 1) * currentPageSize + 1;
            const toCount = Math.min(currentPageNumber * currentPageSize, currentTotalCount);
            $tableCountSummary.text(`Showing ${fromCount} to ${toCount} of ${currentTotalCount} entries`);
        }
    }

    // Parent row collapse / expand toggle
    $(document).on('click', '.secmanu-parent-row.is-collapsible', function (e) {
        if ($(e.target).closest('.secmanu-actions-group').length) {
            return;
        }
        const $row = $(this);
        const parentId = parseInt($row.data('id'), 10);
        if (!parentId) return;

        const $children = $tableBody.find(`tr.secmanu-child-row[data-parent-id="${parentId}"]`);
        const $btn = $row.find('.secmanu-collapse-btn');

        if (expandedParentIds.has(parentId)) {
            expandedParentIds.delete(parentId);
            $row.addClass('is-collapsed');
            $btn.attr('aria-expanded', 'false');
            $children.hide();
        } else {
            expandedParentIds.add(parentId);
            $row.removeClass('is-collapsed');
            $btn.attr('aria-expanded', 'true');
            $children.show();
        }
    });

    // 5. Render Pagination Controls
    function renderPaginationControls() {
        $paginationUl.empty();

        if (currentTotalCount === 0) {
            $paginationNav.addClass('d-none');
            return;
        }

        $paginationNav.removeClass('d-none');

        const prevDisabled = !hasPreviousPage && currentPageNumber <= 1;
        $paginationUl.append(`
            <li class="page-item ${prevDisabled ? 'disabled' : ''}">
                <button type="button" class="page-link" id="btnPagePrev" ${prevDisabled ? 'disabled' : ''} aria-label="Previous">
                    <i class="bi bi-chevron-left"></i>
                </button>
            </li>
        `);

        const maxButtons = 5;
        let startPage = Math.max(1, currentPageNumber - Math.floor(maxButtons / 2));
        let endPage = Math.min(currentTotalPages, startPage + maxButtons - 1);

        if (endPage - startPage + 1 < maxButtons) {
            startPage = Math.max(1, endPage - maxButtons + 1);
        }

        if (startPage > 1) {
            $paginationUl.append(`
                <li class="page-item"><button type="button" class="page-link page-num-btn" data-page="1">1</button></li>
            `);
            if (startPage > 2) {
                $paginationUl.append(`<li class="page-item disabled"><span class="page-link">&hellip;</span></li>`);
            }
        }

        for (let p = startPage; p <= endPage; p++) {
            const isActive = p === currentPageNumber;
            $paginationUl.append(`
                <li class="page-item ${isActive ? 'active' : ''}">
                    <button type="button" class="page-link page-num-btn" data-page="${p}">${p}</button>
                </li>
            `);
        }

        if (endPage < currentTotalPages) {
            if (endPage < currentTotalPages - 1) {
                $paginationUl.append(`<li class="page-item disabled"><span class="page-link">&hellip;</span></li>`);
            }
            $paginationUl.append(`
                <li class="page-item"><button type="button" class="page-link page-num-btn" data-page="${currentTotalPages}">${currentTotalPages}</button></li>
            `);
        }

        const nextDisabled = !hasNextPage && currentPageNumber >= currentTotalPages;
        $paginationUl.append(`
            <li class="page-item ${nextDisabled ? 'disabled' : ''}">
                <button type="button" class="page-link" id="btnPageNext" ${nextDisabled ? 'disabled' : ''} aria-label="Next">
                    <i class="bi bi-chevron-right"></i>
                </button>
            </li>
        `);
    }

    // 6. Pagination Clicks
    $(document).on('click', '.page-num-btn', function () {
        const page = parseInt($(this).data('page'), 10);
        if (page && page !== currentPageNumber) {
            currentPageNumber = page;
            loadSecurityManus();
        }
    });

    $(document).on('click', '#btnPagePrev', function () {
        if (currentPageNumber > 1) {
            currentPageNumber--;
            loadSecurityManus();
        }
    });

    $(document).on('click', '#btnPageNext', function () {
        if (currentPageNumber < currentTotalPages) {
            currentPageNumber++;
            loadSecurityManus();
        }
    });

    // 7. Search & Filter Handlers
    function executeSearch() {
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        currentSearchTerm = $searchInput.val().trim();
        currentPageNumber = 1;
        loadSecurityManus();
    }

    $btnSearchSubmit.on('click', function () {
        executeSearch();
    });

    $searchInput.on('input', function () {
        const val = $(this).val().trim();
        if (val.length > 0) {
            $searchClearBtn.show();
        } else {
            $searchClearBtn.hide();
        }

        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(function () {
            currentSearchTerm = val;
            currentPageNumber = 1;
            loadSecurityManus();
        }, 350);
    });

    $searchInput.on('keydown', function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            executeSearch();
        }
    });

    $searchClearBtn.on('click', function () {
        $searchInput.val('');
        $(this).hide();
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        if (currentSearchTerm !== '') {
            currentSearchTerm = '';
            currentPageNumber = 1;
            loadSecurityManus();
        }
    });

    $pageSizeFilter.on('change', function () {
        currentPageSize = parseInt($(this).val(), 10) || 100;
        currentPageNumber = 1;
        loadSecurityManus();
    });

    $btnResetFilters.on('click', function () {
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        $searchInput.val('');
        $searchClearBtn.hide();
        currentSearchTerm = '';
        currentPageSize = 100;
        $pageSizeFilter.val('100');
        currentPageNumber = 1;
        loadSecurityManus();
    });

    $btnRetry.on('click', function () {
        loadSecurityManus();
    });

    // 8. View Details Modal Handler
    $(document).on('click', '.btn-view-secmanu', function () {
        const id = parseInt($(this).data('id'), 10);
        const item = allFetchedItems.find(x => x.id === id);
        if (!item) return;

        $('#viewSecManuId').text(`#${item.id}`);
        $('#viewSecManuName').text(item.manuName || '-');
        $('#viewSecManuParent').text(item.parentManuName ? `${item.parentManuName} (#${item.parentManuId})` : 'Root Menu');
        $('#viewSecManuController').text(item.controllerName || '-');
        $('#viewSecManuAction').text(item.actionName || '-');
        $('#viewSecManuIcon').html(item.icon ? `<i class="${sanitizeIconClass(item.icon)} me-1"></i> <code>${escapeHtml(item.icon)}</code>` : '-');
        $('#viewSecManuSort').text(item.sort != null ? item.sort : '-');
        $('#viewSecManuStatus').html(
            item.status === 1
                ? '<span class="badge bg-success-subtle text-success">Active</span>'
                : '<span class="badge bg-danger-subtle text-danger">Inactive</span>'
        );
        $('#viewSecManuCreatedOn').text(formatDateTime(item.createdOn));
        $('#viewSecManuUpdatedOn').text(formatDateTime(item.updatedOn));

        if (viewModalInstance) {
            viewModalInstance.show();
        }
    });

    // 8.5. Searchable Parent Menu Combobox + Create & Edit SecurityManu
    function loadParentMenus(onLoaded) {
        const token = getAuthToken();
        const headers = { 'Accept': 'application/json' };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        $.ajax({
            url: GET_ALL_PARENT_MENUS_URL,
            type: 'GET',
            dataType: 'json',
            headers: headers,
            cache: false,
            success: function (res) {
                if (res && res.succeeded !== false && Array.isArray(res.data)) {
                    parentMenusList = res.data;
                } else if (Array.isArray(res)) {
                    parentMenusList = res;
                } else {
                    parentMenusList = [];
                }
                if (typeof onLoaded === 'function') onLoaded();
            },
            error: function (xhr) {
                console.error('[SecurityManus] Failed to load parent menus:', xhr);
                parentMenusList = [];
            }
        });
    }

    function initParentMenuCombobox(opts) {
        const $wrap = $(opts.wrapSelector);
        const $hiddenId = $(opts.hiddenIdSelector);
        const $search = $(opts.searchSelector);
        const $clearBtn = $(opts.clearSelector);
        const $dropdown = $(opts.dropdownSelector);
        let filtered = [];
        let highlightedIdx = -1;
        let excludedId = null;

        function render(filterText) {
            const query = (filterText || '').trim().toLowerCase();
            filtered = parentMenusList.filter(function (pm) {
                if (excludedId !== null && pm.id === excludedId) return false;
                const name = (pm.manuName || '').toLowerCase();
                return !query || name.includes(query);
            });

            highlightedIdx = filtered.length > 0 ? 0 : -1;
            $dropdown.empty();

            if (filtered.length === 0) {
                $dropdown.append('<li class="parent-menu-empty">No matching parent menus</li>');
                return;
            }

            const selectedId = $hiddenId.val();
            filtered.forEach(function (pm, idx) {
                const isSelected = String(pm.id) === String(selectedId);
                const isActive = idx === highlightedIdx;
                const iconCls = sanitizeIconClass(pm.icon);
                $dropdown.append(`
                    <li class="parent-menu-option ${isActive ? 'active' : ''} ${isSelected ? 'selected' : ''}"
                        data-index="${idx}"
                        data-id="${pm.id}"
                        role="option"
                        aria-selected="${isSelected ? 'true' : 'false'}">
                        <span class="d-flex align-items-center gap-2">
                            <i class="${iconCls} text-primary"></i>
                            <span>${escapeHtml(pm.manuName || 'Unnamed')}</span>
                        </span>
                        <span class="text-muted small">#${pm.id}</span>
                    </li>
                `);
            });
        }

        function open() {
            render($search.val());
            $dropdown.addClass('show');
            $search.attr('aria-expanded', 'true');
        }

        function close() {
            $dropdown.removeClass('show');
            $search.attr('aria-expanded', 'false');
            highlightedIdx = -1;
        }

        function updateHighlight() {
            const $options = $dropdown.find('.parent-menu-option');
            $options.removeClass('active');
            if (highlightedIdx >= 0 && highlightedIdx < $options.length) {
                const $active = $options.eq(highlightedIdx);
                $active.addClass('active');
                $active[0].scrollIntoView({ block: 'nearest' });
            }
        }

        function selectItem(item) {
            if (!item) return;
            $hiddenId.val(item.id);
            $search.val(item.manuName || '');
            $clearBtn.show();
            close();
        }

        $search.on('focus', function () {
            open();
        });

        $search.on('input', function () {
            const val = $(this).val();
            $hiddenId.val('');
            if (val.trim().length > 0) {
                $clearBtn.show();
            } else {
                $clearBtn.hide();
            }
            open();
        });

        $search.on('keydown', function (e) {
            const isOpen = $dropdown.hasClass('show');

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (!isOpen) {
                    open();
                    return;
                }
                if (filtered.length > 0) {
                    highlightedIdx = (highlightedIdx + 1) % filtered.length;
                    updateHighlight();
                }
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!isOpen) {
                    open();
                    return;
                }
                if (filtered.length > 0) {
                    highlightedIdx = (highlightedIdx - 1 + filtered.length) % filtered.length;
                    updateHighlight();
                }
            } else if (e.key === 'Enter') {
                if (isOpen && highlightedIdx >= 0 && highlightedIdx < filtered.length) {
                    e.preventDefault();
                    selectItem(filtered[highlightedIdx]);
                }
            } else if (e.key === 'Escape') {
                if (isOpen) {
                    e.preventDefault();
                    close();
                }
            }
        });

        $dropdown.on('mousedown', '.parent-menu-option', function (e) {
            e.preventDefault();
            const idx = parseInt($(this).data('index'), 10);
            if (!isNaN(idx) && filtered[idx]) {
                selectItem(filtered[idx]);
            }
        });

        $clearBtn.on('click', function () {
            $hiddenId.val('');
            $search.val('');
            $(this).hide();
            $search.trigger('focus');
            open();
        });

        $(document).on('click', function (e) {
            if (!$wrap.is(e.target) && $wrap.has(e.target).length === 0) {
                close();
            }
        });

        return {
            setValue: function (id, name, excludeId) {
                excludedId = excludeId !== undefined ? excludeId : null;
                $hiddenId.val(id ? String(id) : '');
                $search.val(name || '');
                if (name) {
                    $clearBtn.show();
                } else {
                    $clearBtn.hide();
                }
                close();
            },
            refreshIfOpen: function () {
                if ($dropdown.hasClass('show')) {
                    render($search.val());
                }
            }
        };
    }

    const createParentCombo = initParentMenuCombobox({
        wrapSelector: '#createParentMenuCombobox',
        hiddenIdSelector: '#createParentManuId',
        searchSelector: '#createParentMenuSearch',
        clearSelector: '#clearCreateParentMenu',
        dropdownSelector: '#createParentMenuDropdown'
    });

    const editParentCombo = initParentMenuCombobox({
        wrapSelector: '#editParentMenuCombobox',
        hiddenIdSelector: '#editParentManuId',
        searchSelector: '#editParentMenuSearch',
        clearSelector: '#clearEditParentMenu',
        dropdownSelector: '#editParentMenuDropdown'
    });

    $createIcon.on('input', function () {
        const iconCls = sanitizeIconClass($(this).val());
        $createIconPreview.html(`<i class="${iconCls}"></i>`);
    });

    $editIcon.on('input', function () {
        const iconCls = sanitizeIconClass($(this).val());
        $editIconPreview.html(`<i class="${iconCls}"></i>`);
    });

    $btnOpenCreate.on('click', function () {
        $createAlert.addClass('d-none').text('');
        createParentCombo.setValue(null, '', null);
        $createManuName.val('');
        $createControllerName.val('');
        $createActionName.val('');
        $createIcon.val('');
        $createIconPreview.html('<i class="bi bi-menu-button-wide"></i>');
        $createSort.val('1');

        loadParentMenus(function () {
            createParentCombo.refreshIfOpen();
        });

        if (createModalInstance) {
            createModalInstance.show();
            setTimeout(function () { $createManuName.trigger('focus'); }, 200);
        }
    });

    function submitSecManuForm(opts) {
        opts.$alert.addClass('d-none').text('');

        const manuName = opts.$name.val().trim();
        if (!manuName) {
            opts.$alert.removeClass('d-none').text('Menu Name is required.');
            opts.$name.trigger('focus');
            return;
        }

        const parentIdRaw = opts.$parentId.val();
        const parentManuId = parentIdRaw ? parseInt(parentIdRaw, 10) : null;
        const sortParsed = parseInt(opts.$sort.val(), 10);
        const sortVal = isNaN(sortParsed) ? 0 : sortParsed;

        const payload = {
            id: opts.id,
            parentManuId: parentManuId,
            manuName: manuName,
            controllerName: opts.$controller.val().trim(),
            actionName: opts.$action.val().trim(),
            icon: opts.$icon.val().trim(),
            sort: sortVal
        };

        opts.$btn.prop('disabled', true);
        opts.$btnText.text(opts.loadingText);

        const token = getAuthToken();
        const headers = {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
        };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        $.ajax({
            url: BASE_SECMANU_URL,
            type: opts.method,
            data: JSON.stringify(payload),
            headers: headers,
            dataType: 'json',
            success: function (res) {
                if (res && res.succeeded === false) {
                    opts.$alert.removeClass('d-none').text(res.message || opts.defaultError);
                    return;
                }
                if (opts.modalInstance) {
                    opts.modalInstance.hide();
                }
                const successMsg = (res && res.message) ? res.message : opts.defaultSuccess;
                showToast(successMsg, true);
                if (opts.resetPage) {
                    currentPageNumber = 1;
                }
                loadSecurityManus();
            },
            error: function (xhr) {
                let errorMsg = opts.defaultError;
                if (xhr.status === 401) {
                    errorMsg = 'Session expired or unauthorized. Please re-login.';
                } else if (xhr.responseJSON && xhr.responseJSON.message) {
                    errorMsg = xhr.responseJSON.message;
                } else if (xhr.responseJSON && xhr.responseJSON.errors) {
                    const firstKey = Object.keys(xhr.responseJSON.errors)[0];
                    errorMsg = xhr.responseJSON.errors[firstKey][0] || errorMsg;
                }
                opts.$alert.removeClass('d-none').text(errorMsg);
            },
            complete: function () {
                opts.$btn.prop('disabled', false);
                opts.$btnText.text(opts.defaultBtnText);
            }
        });
    }

    $createForm.on('submit', function (e) {
        e.preventDefault();
        submitSecManuForm({
            id: 0,
            method: 'POST',
            modalInstance: createModalInstance,
            $alert: $createAlert,
            $parentId: $createParentManuId,
            $name: $createManuName,
            $controller: $createControllerName,
            $action: $createActionName,
            $icon: $createIcon,
            $sort: $createSort,
            $btn: $btnSubmitCreate,
            $btnText: $btnSubmitCreateText,
            loadingText: 'Saving...',
            defaultBtnText: 'Save Menu',
            defaultSuccess: 'Security menu created successfully.',
            defaultError: 'Failed to create security menu.',
            resetPage: true
        });
    });

    $(document).on('click', '.btn-edit-secmanu', function () {
        const id = parseInt($(this).data('id'), 10);
        const item = allFetchedItems.find(x => x.id === id);
        if (!item) return;

        $editAlert.addClass('d-none').text('');
        $editId.val(item.id);
        editParentCombo.setValue(item.parentManuId, item.parentManuName || '', item.id);
        $editManuName.val(item.manuName || '');
        $editControllerName.val(item.controllerName || '');
        $editActionName.val(item.actionName || '');
        $editIcon.val(item.icon || '');
        $editIconPreview.html(`<i class="${sanitizeIconClass(item.icon)}"></i>`);
        $editSort.val(item.sort != null ? item.sort : 0);

        loadParentMenus(function () {
            editParentCombo.refreshIfOpen();
        });

        if (editModalInstance) {
            editModalInstance.show();
            setTimeout(function () { $editManuName.trigger('focus'); }, 200);
        }
    });

    $editForm.on('submit', function (e) {
        e.preventDefault();
        const id = parseInt($editId.val(), 10);
        if (!id) return;

        submitSecManuForm({
            id: id,
            method: 'PUT',
            modalInstance: editModalInstance,
            $alert: $editAlert,
            $parentId: $editParentManuId,
            $name: $editManuName,
            $controller: $editControllerName,
            $action: $editActionName,
            $icon: $editIcon,
            $sort: $editSort,
            $btn: $btnSubmitEdit,
            $btnText: $btnSubmitEditText,
            loadingText: 'Updating...',
            defaultBtnText: 'Update Menu',
            defaultSuccess: 'Security menu updated successfully.',
            defaultError: 'Failed to update security menu.',
            resetPage: false
        });
    });

    // 9. Delete SecurityManu Handlers
    $(document).on('click', '.btn-delete-secmanu', function () {
        const id = parseInt($(this).data('id'), 10);
        const item = allFetchedItems.find(x => x.id === id);
        if (!item) return;

        pendingDeleteId = id;
        $('#deleteSecManuTargetName').text(item.manuName || 'Unnamed Menu');
        $('#deleteSecManuTargetId').text(`#${item.id}`);

        if (deleteModalInstance) {
            deleteModalInstance.show();
        }
    });

    $btnConfirmDelete.on('click', function () {
        if (!pendingDeleteId) return;

        $btnConfirmDelete.prop('disabled', true);
        $btnConfirmDeleteText.text('Deleting...');

        const token = getAuthToken();
        const headers = { 'Accept': 'application/json' };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        $.ajax({
            url: `${BASE_SECMANU_URL}/${pendingDeleteId}`,
            type: 'DELETE',
            headers: headers,
            dataType: 'json',
            success: function (res) {
                if (deleteModalInstance) {
                    deleteModalInstance.hide();
                }

                if (res && res.succeeded === false) {
                    showToast(res.message || 'Failed to delete security menu.', false);
                    return;
                }

                const successMsg = (res && res.message) ? res.message : 'Security menu deleted successfully.';
                showToast(successMsg, true);

                if (allFetchedItems.length === 1 && currentPageNumber > 1) {
                    currentPageNumber--;
                }
                loadSecurityManus();
            },
            error: function (xhr) {
                if (deleteModalInstance) {
                    deleteModalInstance.hide();
                }
                let errorMsg = 'Failed to delete security menu.';
                if (xhr.status === 401) {
                    errorMsg = 'Session expired or unauthorized. Please re-login.';
                } else if (xhr.responseJSON && xhr.responseJSON.message) {
                    errorMsg = xhr.responseJSON.message;
                }
                showToast(errorMsg, false);
            },
            complete: function () {
                $btnConfirmDelete.prop('disabled', false);
                $btnConfirmDeleteText.text('Delete Menu');
                pendingDeleteId = null;
            }
        });
    });

    // Initial Load
    loadSecurityManus();
});
