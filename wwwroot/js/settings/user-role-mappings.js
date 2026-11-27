/**
 * ZamZam Trims (BD) Limited - Settings User Role Mappings (user-role-mappings.js)
 * ------------------------------------------------------------------------
 * Handles fetching, searching, pagination, and viewing user role mappings.
 * API Endpoint:
 *   GET {ApiBaseUrl}/api/UserRoleMapping/GetAll?SearchTerm={term}&PageNumber={page}&PageSize={size}
 */

$(function () {
    'use strict';

    // 1. Configuration & DOM Elements
    const $container = $('#userRoleMappingsPageContainer');
    let apiBaseUrl = ($container.data('api-base-url') || 'https://localhost:7148').replace(/\/+$/, '');

    // Mixed content safeguard
    if (window.location.protocol === 'https:' && apiBaseUrl.startsWith('http://localhost:')) {
        apiBaseUrl = apiBaseUrl.replace('http://localhost:', 'https://localhost:');
    }

    const GET_ALL_URL = `${apiBaseUrl}/api/UserRoleMapping/GetAll`;
    const BASE_MAPPING_URL = `${apiBaseUrl}/api/UserRoleMapping`;
    const GET_ALL_USERS_URL = `${apiBaseUrl}/api/Users/GetAllUsers`;
    const GET_ALL_ROLES_URL = `${apiBaseUrl}/api/Role/GetAllRoles`;
    const GET_ALL_ROLES_FALLBACK_URL = `${apiBaseUrl}/api/Role/GetAll`;

    // Table & States
    const $table = $('#mappingsTable');
    const $tableBody = $('#mappingsTableBody');
    const $emptyState = $('#tableEmptyState');
    const $loadingState = $('#tableLoadingState');
    const $noResultsState = $('#tableNoResultsState');
    const $errorState = $('#tableErrorState');
    const $errorMessageText = $('#errorMessageText');
    const $tableCountSummary = $('#tableCountSummary');
    const $paginationNav = $('#mappingsPaginationNav');
    const $paginationUl = $('#mappingsPaginationUl');

    // Controls
    const $searchInput = $('#searchMappingInput');
    const $searchClearBtn = $('#searchClearBtn');
    const $btnSearchSubmit = $('#btnSearchSubmit');
    const $pageSizeFilter = $('#filterPageSize');
    const $btnResetFilters = $('#btnResetFilters');
    const $btnRetry = $('#btnRetryMappings');

    // Modals & Toast
    const $createModalEl = $('#createMappingModal');
    let createModalInstance = null;
    if ($createModalEl.length && typeof bootstrap !== 'undefined') {
        createModalInstance = new bootstrap.Modal($createModalEl[0]);
    }

    const $btnOpenCreate = $('#btnOpenCreateMappingModal');
    const $createForm = $('#createMappingForm');
    const $createAlert = $('#createMappingAlert');
    const $createUserSearch = $('#createMappingUserSearch');
    const $createUserId = $('#createMappingUserId');
    const $createRoleSearch = $('#createMappingRoleSearch');
    const $createRoleId = $('#createMappingRoleId');
    const $btnSubmitCreate = $('#btnSubmitCreateMapping');
    const $btnSubmitCreateText = $('#btnSubmitCreateText');

    const $editModalEl = $('#editMappingModal');
    let editModalInstance = null;
    if ($editModalEl.length && typeof bootstrap !== 'undefined') {
        editModalInstance = new bootstrap.Modal($editModalEl[0]);
    }

    const $editForm = $('#editMappingForm');
    const $editAlert = $('#editMappingAlert');
    const $editMappingId = $('#editMappingId');
    const $editUserSearch = $('#editMappingUserSearch');
    const $editUserId = $('#editMappingUserId');
    const $editRoleSearch = $('#editMappingRoleSearch');
    const $editRoleId = $('#editMappingRoleId');
    const $btnSubmitEdit = $('#btnSubmitEditMapping');
    const $btnSubmitEditText = $('#btnSubmitEditText');

    const $viewModalEl = $('#viewMappingModal');
    let viewModalInstance = null;
    if ($viewModalEl.length && typeof bootstrap !== 'undefined') {
        viewModalInstance = new bootstrap.Modal($viewModalEl[0]);
    }

    const $deleteModalEl = $('#deleteMappingModal');
    let deleteModalInstance = null;
    if ($deleteModalEl.length && typeof bootstrap !== 'undefined') {
        deleteModalInstance = new bootstrap.Modal($deleteModalEl[0]);
    }

    const $btnConfirmDelete = $('#btnConfirmDeleteMapping');
    const $btnConfirmDeleteText = $('#btnConfirmDeleteText');

    const $toastEl = $('#dashToast');
    let toastInstance = null;
    if ($toastEl.length && typeof bootstrap !== 'undefined') {
        toastInstance = new bootstrap.Toast($toastEl[0], { delay: 3500 });
    }
    const $toastMessage = $('#dashToastMessage');

    // State Variables
    let currentPageNumber = 1;
    let currentPageSize = 10;
    let currentSearchTerm = '';
    let searchDebounceTimer = null;
    let allFetchedMappings = [];
    let currentTotalCount = 0;
    let currentTotalPages = 1;
    let hasPreviousPage = false;
    let hasNextPage = false;
    let isFetching = false;
    let pendingDeleteMappingId = null;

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

    function getInitials(name) {
        if (!name || !name.trim()) return 'U';
        const parts = name.trim().split(/\s+/);
        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return parts[0].substring(0, 2).toUpperCase();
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

    // 3. Load User Role Mappings from API
    function loadMappings() {
        if (isFetching) return;
        isFetching = true;

        showState('loading');
        $tableBody.empty();

        const token = getAuthToken();
        const headers = { 'Accept': 'application/json' };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const queryParams = {
            PageNumber: currentPageNumber,
            PageSize: currentPageSize
        };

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

                    allFetchedMappings = items;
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
                        renderMappingsTable(items);
                        renderPaginationControls();
                    }
                } else if (Array.isArray(response)) {
                    allFetchedMappings = response;
                    currentTotalCount = response.length;
                    currentTotalPages = Math.max(1, Math.ceil(currentTotalCount / currentPageSize));
                    hasPreviousPage = currentPageNumber > 1;
                    hasNextPage = currentPageNumber < currentTotalPages;

                    if (response.length === 0) {
                        showState(currentSearchTerm ? 'no-results' : 'empty');
                        $tableCountSummary.text('Showing 0 to 0 of 0 entries');
                    } else {
                        showState('normal');
                        renderMappingsTable(response);
                        renderPaginationControls();
                    }
                } else {
                    showState('empty');
                    $tableCountSummary.text('Showing 0 to 0 of 0 entries');
                }
            },
            error: function (xhr, status, error) {
                console.error('[UserRoleMappings] Load error:', status, error, xhr);
                let msg = 'Failed to fetch user role mappings from the server. Please verify your connection or API status.';
                if (xhr.status === 401) {
                    msg = 'Session expired or unauthorized. Please re-login to access user role mappings.';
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
    function renderMappingsTable(items) {
        $tableBody.empty();

        items.forEach(function (item) {
            const safeUserName = escapeHtml(item.userName || 'Unknown User');
            const safeUserEmail = escapeHtml(item.userEmail || '—');
            const safeRoleName = escapeHtml(item.roleName || 'Unassigned');
            const initials = escapeHtml(getInitials(item.userName));

            const rowHtml = `
                <tr data-id="${item.id}">
                    <td>
                        <span class="mapping-id-pill">#${item.id}</span>
                    </td>
                    <td>
                        <div class="d-flex align-items-center gap-2">
                            <div class="mapping-user-avatar">${initials}</div>
                            <div>
                                <h6 class="mapping-user-name mb-0">${safeUserName}</h6>
                                <small class="text-muted">${safeUserEmail}</small>
                            </div>
                        </div>
                    </td>
                    <td>
                        <span class="mapping-role-badge">
                            <i class="bi bi-shield-lock-fill"></i>
                            <span>${safeRoleName}</span>
                        </span>
                    </td>
                    <td class="text-end">
                        <div class="mappings-actions-group">
                            <button type="button"
                                    class="btn-action-icon btn-action-view btn-view-mapping"
                                    data-id="${item.id}"
                                    title="View Mapping Details">
                                <i class="bi bi-eye"></i>
                            </button>
                            <button type="button"
                                    class="btn-action-icon btn-action-edit btn-edit-mapping"
                                    data-id="${item.id}"
                                    title="Update Mapping">
                                <i class="bi bi-pencil-square"></i>
                            </button>
                            <button type="button"
                                    class="btn-action-icon btn-action-delete btn-delete-mapping"
                                    data-id="${item.id}"
                                    title="Delete Mapping">
                                <i class="bi bi-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;

            $tableBody.append(rowHtml);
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
            loadMappings();
        }
    });

    $(document).on('click', '#btnPagePrev', function () {
        if (currentPageNumber > 1) {
            currentPageNumber--;
            loadMappings();
        }
    });

    $(document).on('click', '#btnPageNext', function () {
        if (currentPageNumber < currentTotalPages) {
            currentPageNumber++;
            loadMappings();
        }
    });

    // 7. Search & Filter Handlers
    function executeSearch() {
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        currentSearchTerm = $searchInput.val().trim();
        currentPageNumber = 1;
        loadMappings();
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
            loadMappings();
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
            loadMappings();
        }
    });

    $pageSizeFilter.on('change', function () {
        currentPageSize = parseInt($(this).val(), 10) || 10;
        currentPageNumber = 1;
        loadMappings();
    });

    $btnResetFilters.on('click', function () {
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        $searchInput.val('');
        $searchClearBtn.hide();
        currentSearchTerm = '';
        currentPageSize = 10;
        $pageSizeFilter.val('10');
        currentPageNumber = 1;
        loadMappings();
    });

    $btnRetry.on('click', function () {
        loadMappings();
    });

    // 8. Create Mapping Handlers & Searchable Selectors
    function createSearchableSelect(config) {
        const $wrapper = $(config.wrapperSelector);
        const $input = $(config.inputSelector);
        const $clearBtn = $(config.clearBtnSelector);
        const $hiddenId = $(config.hiddenIdSelector);
        const $dropdown = $(config.dropdownSelector);

        let items = [];
        let isLoading = false;
        let currentMatches = [];
        let highlightedIndex = -1;

        function updateHighlight() {
            const $options = $dropdown.find('.search-select-option');
            $options.removeClass('highlighted');
            if (highlightedIndex >= 0 && highlightedIndex < $options.length) {
                const $target = $options.eq(highlightedIndex).addClass('highlighted');
                const container = $dropdown[0];
                const el = $target[0];
                if (container && el) {
                    const top = el.offsetTop;
                    const bottom = top + el.offsetHeight;
                    if (top < container.scrollTop) {
                        container.scrollTop = top;
                    } else if (bottom > container.scrollTop + container.clientHeight) {
                        container.scrollTop = bottom - container.clientHeight;
                    }
                }
            }
        }

        function render(filterText) {
            if (isLoading) {
                $dropdown.html(`<div class="search-select-empty">${escapeHtml(config.loadingText)}</div>`).show();
                currentMatches = [];
                highlightedIndex = -1;
                return;
            }

            const term = (filterText || '').trim().toLowerCase();
            currentMatches = term === ''
                ? items
                : items.filter(function (item) { return config.matchFn(item, term); });

            if (currentMatches.length === 0) {
                $dropdown.html(`<div class="search-select-empty">${escapeHtml(config.emptyText)}</div>`).show();
                highlightedIndex = -1;
                return;
            }

            const selectedId = parseInt($hiddenId.val(), 10);
            let html = '';
            currentMatches.forEach(function (item, idx) {
                const isSelected = item.id === selectedId ? 'selected' : '';
                html += `<div class="search-select-option ${isSelected}" data-index="${idx}">${config.renderOptionHtml(item)}</div>`;
            });

            $dropdown.html(html).show();
            highlightedIndex = 0;
            updateHighlight();
        }

        function selectItem(item) {
            if (!item) return;
            $hiddenId.val(item.id);
            $input.val(config.getLabel(item));
            $clearBtn.show();
            $dropdown.hide();
            highlightedIndex = -1;
        }

        $input.on('focus', function () {
            render($hiddenId.val() ? '' : $(this).val());
        });

        $input.on('input', function () {
            const val = $(this).val();
            $hiddenId.val('');
            if (val.length > 0) {
                $clearBtn.show();
            } else {
                $clearBtn.hide();
            }
            render(val);
        });

        $input.on('keydown', function (e) {
            const isOpen = $dropdown.is(':visible');
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (!isOpen) {
                    render($hiddenId.val() ? '' : $(this).val());
                    return;
                }
                if (currentMatches.length > 0) {
                    highlightedIndex = (highlightedIndex + 1) % currentMatches.length;
                    updateHighlight();
                }
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!isOpen) {
                    render($hiddenId.val() ? '' : $(this).val());
                    return;
                }
                if (currentMatches.length > 0) {
                    highlightedIndex = highlightedIndex <= 0 ? currentMatches.length - 1 : highlightedIndex - 1;
                    updateHighlight();
                }
            } else if (e.key === 'Enter') {
                if (isOpen && highlightedIndex >= 0 && highlightedIndex < currentMatches.length) {
                    e.preventDefault();
                    selectItem(currentMatches[highlightedIndex]);
                }
            } else if (e.key === 'Escape') {
                if (isOpen) {
                    e.stopPropagation();
                    $dropdown.hide();
                }
            }
        });

        $clearBtn.on('click', function () {
            $input.val('');
            $hiddenId.val('');
            $(this).hide();
            render('');
            $input.trigger('focus');
        });

        $dropdown.on('click', '.search-select-option', function () {
            const idx = parseInt($(this).data('index'), 10);
            if (!isNaN(idx) && currentMatches[idx]) {
                selectItem(currentMatches[idx]);
            }
        });

        $(document).on('click', function (e) {
            if ($wrapper.length && !$(e.target).closest(config.wrapperSelector).length) {
                $dropdown.hide();
            }
        });

        return {
            setLoading: function (loading, placeholder) {
                isLoading = loading;
                $input.val('').prop('disabled', loading).attr('placeholder', placeholder);
                $hiddenId.val('');
                $clearBtn.hide();
                $dropdown.hide();
            },
            setItems: function (list, placeholder) {
                items = Array.isArray(list) ? list : [];
                isLoading = false;
                $input.prop('disabled', false).attr('placeholder', placeholder);
            },
            setSelected: function (id, label) {
                if (id) {
                    $hiddenId.val(id);
                    $input.val(label || '');
                    $clearBtn.show();
                } else {
                    $hiddenId.val('');
                    $input.val('');
                    $clearBtn.hide();
                }
                $dropdown.hide();
            }
        };
    }

    function userSelectConfig(prefix, clearBtnId) {
        return {
            wrapperSelector: `#${prefix}UserWrapper`,
            inputSelector: `#${prefix}UserSearch`,
            clearBtnSelector: `#${clearBtnId}`,
            hiddenIdSelector: `#${prefix}UserId`,
            dropdownSelector: `#${prefix}UserDropdown`,
            loadingText: 'Loading users...',
            emptyText: 'No matching users found',
            matchFn: function (u, term) {
                return (u.name || '').toLowerCase().includes(term) ||
                       (u.email || '').toLowerCase().includes(term) ||
                       (u.userName || '').toLowerCase().includes(term);
            },
            renderOptionHtml: function (u) {
                const displayName = escapeHtml(u.name || u.userName || `User #${u.id}`);
                const email = escapeHtml(u.email || '');
                return `<div class="fw-semibold text-dark small">${displayName}</div>` +
                       (email ? `<div class="text-muted" style="font-size: 0.78rem;">${email}</div>` : '');
            },
            getLabel: function (u) {
                return u.email
                    ? `${u.name || u.userName || 'User'} (${u.email})`
                    : (u.name || u.userName || `User #${u.id}`);
            }
        };
    }

    function roleSelectConfig(prefix, clearBtnId) {
        return {
            wrapperSelector: `#${prefix}RoleWrapper`,
            inputSelector: `#${prefix}RoleSearch`,
            clearBtnSelector: `#${clearBtnId}`,
            hiddenIdSelector: `#${prefix}RoleId`,
            dropdownSelector: `#${prefix}RoleDropdown`,
            loadingText: 'Loading roles...',
            emptyText: 'No matching roles found',
            matchFn: function (r, term) {
                return (r.name || '').toLowerCase().includes(term) ||
                       (r.description || '').toLowerCase().includes(term);
            },
            renderOptionHtml: function (r) {
                const safeName = escapeHtml(r.name || `Role #${r.id}`);
                const desc = r.description ? escapeHtml(r.description) : '';
                return `<div class="fw-semibold text-dark small">${safeName}</div>` +
                       (desc ? `<div class="text-muted" style="font-size: 0.78rem;">${desc}</div>` : '');
            },
            getLabel: function (r) {
                return r.name || `Role #${r.id}`;
            }
        };
    }

    const userSelect = createSearchableSelect(userSelectConfig('createMapping', 'clearUserSearchBtn'));
    const roleSelect = createSearchableSelect(roleSelectConfig('createMapping', 'clearRoleSearchBtn'));
    const editUserSelect = createSearchableSelect(userSelectConfig('editMapping', 'clearEditUserSearchBtn'));
    const editRoleSelect = createSearchableSelect(roleSelectConfig('editMapping', 'clearEditRoleSearchBtn'));

    function loadUsersDropdown(targetSelect, initialSelection) {
        const token = getAuthToken();
        const headers = { 'Accept': 'application/json' };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        targetSelect.setLoading(true, 'Loading users...');

        $.ajax({
            url: GET_ALL_USERS_URL,
            type: 'GET',
            headers: headers,
            dataType: 'json',
            cache: false,
            success: function (res) {
                const users = (res && Array.isArray(res.data)) ? res.data : (Array.isArray(res) ? res : []);
                targetSelect.setItems(users, 'Search user by name, email, or username...');
                if (initialSelection && initialSelection.id) {
                    targetSelect.setSelected(initialSelection.id, initialSelection.label);
                }
            },
            error: function (xhr) {
                console.error('[UserRoleMappings] Users dropdown load error:', xhr);
                targetSelect.setItems([], 'Failed to load users');
                if (initialSelection && initialSelection.id) {
                    targetSelect.setSelected(initialSelection.id, initialSelection.label);
                }
            }
        });
    }

    function extractRolesList(res) {
        const dataObj = res && res.data ? res.data : res;
        return Array.isArray(dataObj) ? dataObj : (dataObj && Array.isArray(dataObj.items) ? dataObj.items : []);
    }

    function loadRolesDropdown(targetSelect, initialSelection) {
        const token = getAuthToken();
        const headers = { 'Accept': 'application/json' };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        targetSelect.setLoading(true, 'Loading roles...');

        function applyRoles(res) {
            targetSelect.setItems(extractRolesList(res), 'Search role by name...');
            if (initialSelection && initialSelection.id) {
                targetSelect.setSelected(initialSelection.id, initialSelection.label);
            }
        }

        $.ajax({
            url: GET_ALL_ROLES_URL,
            type: 'GET',
            headers: headers,
            dataType: 'json',
            cache: false,
            success: applyRoles,
            error: function () {
                $.ajax({
                    url: GET_ALL_ROLES_FALLBACK_URL,
                    type: 'GET',
                    data: { PageNumber: 1, PageSize: 100 },
                    headers: headers,
                    dataType: 'json',
                    cache: false,
                    success: applyRoles,
                    error: function (xhr) {
                        console.error('[UserRoleMappings] Roles dropdown load error:', xhr);
                        targetSelect.setItems([], 'Failed to load roles');
                        if (initialSelection && initialSelection.id) {
                            targetSelect.setSelected(initialSelection.id, initialSelection.label);
                        }
                    }
                });
            }
        });
    }

    $btnOpenCreate.on('click', function () {
        $createAlert.addClass('d-none').text('');
        loadUsersDropdown(userSelect);
        loadRolesDropdown(roleSelect);
        if (createModalInstance) {
            createModalInstance.show();
        }
    });

    $createForm.on('submit', function (e) {
        e.preventDefault();
        $createAlert.addClass('d-none').text('');

        const userId = parseInt($createUserId.val(), 10);
        const roleId = parseInt($createRoleId.val(), 10);

        if (!userId || userId <= 0) {
            $createAlert.removeClass('d-none').text('Please search and select a user.');
            $createUserSearch.trigger('focus');
            return;
        }

        if (!roleId || roleId <= 0) {
            $createAlert.removeClass('d-none').text('Please search and select a role.');
            $createRoleSearch.trigger('focus');
            return;
        }

        $btnSubmitCreate.prop('disabled', true);
        $btnSubmitCreateText.text('Saving...');

        const token = getAuthToken();
        const headers = {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
        };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const payload = {
            id: 0,
            userId: userId,
            roleId: roleId
        };

        $.ajax({
            url: BASE_MAPPING_URL,
            type: 'POST',
            data: JSON.stringify(payload),
            headers: headers,
            dataType: 'json',
            success: function (res) {
                if (res && res.succeeded === false) {
                    $createAlert.removeClass('d-none').text(res.message || 'Failed to create user role mapping.');
                    return;
                }
                if (createModalInstance) {
                    createModalInstance.hide();
                }
                const successMsg = (res && res.message) ? res.message : 'User role mapping created successfully.';
                showToast(successMsg, true);
                currentPageNumber = 1;
                loadMappings();
            },
            error: function (xhr) {
                let errorMsg = 'Failed to create user role mapping.';
                if (xhr.status === 401) {
                    errorMsg = 'Session expired or unauthorized. Please re-login.';
                } else if (xhr.responseJSON && xhr.responseJSON.message) {
                    errorMsg = xhr.responseJSON.message;
                } else if (xhr.responseJSON && xhr.responseJSON.errors) {
                    const firstKey = Object.keys(xhr.responseJSON.errors)[0];
                    errorMsg = xhr.responseJSON.errors[firstKey][0] || errorMsg;
                }
                $createAlert.removeClass('d-none').text(errorMsg);
            },
            complete: function () {
                $btnSubmitCreate.prop('disabled', false);
                $btnSubmitCreateText.text('Save Mapping');
            }
        });
    });

    // 9. Update Mapping Handlers
    $(document).on('click', '.btn-edit-mapping', function () {
        const id = parseInt($(this).data('id'), 10);
        const mapping = allFetchedMappings.find(function (m) { return m.id === id; });
        if (!mapping) return;

        $editAlert.addClass('d-none').text('');
        $editMappingId.val(mapping.id);

        const userLabel = mapping.userEmail
            ? `${mapping.userName || 'User'} (${mapping.userEmail})`
            : (mapping.userName || `User #${mapping.userId}`);

        loadUsersDropdown(editUserSelect, { id: mapping.userId, label: userLabel });
        loadRolesDropdown(editRoleSelect, { id: mapping.roleId, label: mapping.roleName || `Role #${mapping.roleId}` });

        if (editModalInstance) {
            editModalInstance.show();
        }
    });

    $editForm.on('submit', function (e) {
        e.preventDefault();
        $editAlert.addClass('d-none').text('');

        const id = parseInt($editMappingId.val(), 10);
        const userId = parseInt($editUserId.val(), 10);
        const roleId = parseInt($editRoleId.val(), 10);

        if (!userId || userId <= 0) {
            $editAlert.removeClass('d-none').text('Please search and select a user.');
            $editUserSearch.trigger('focus');
            return;
        }

        if (!roleId || roleId <= 0) {
            $editAlert.removeClass('d-none').text('Please search and select a role.');
            $editRoleSearch.trigger('focus');
            return;
        }

        $btnSubmitEdit.prop('disabled', true);
        $btnSubmitEditText.text('Updating...');

        const token = getAuthToken();
        const headers = {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
        };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const payload = {
            id: id,
            userId: userId,
            roleId: roleId
        };

        $.ajax({
            url: BASE_MAPPING_URL,
            type: 'PUT',
            data: JSON.stringify(payload),
            headers: headers,
            dataType: 'json',
            success: function (res) {
                if (res && res.succeeded === false) {
                    $editAlert.removeClass('d-none').text(res.message || 'Failed to update user role mapping.');
                    return;
                }
                if (editModalInstance) {
                    editModalInstance.hide();
                }
                const successMsg = (res && res.message) ? res.message : 'User role mapping updated successfully.';
                showToast(successMsg, true);
                loadMappings();
            },
            error: function (xhr) {
                let errorMsg = 'Failed to update user role mapping.';
                if (xhr.status === 401) {
                    errorMsg = 'Session expired or unauthorized. Please re-login.';
                } else if (xhr.responseJSON && xhr.responseJSON.message) {
                    errorMsg = xhr.responseJSON.message;
                } else if (xhr.responseJSON && xhr.responseJSON.errors) {
                    const firstKey = Object.keys(xhr.responseJSON.errors)[0];
                    errorMsg = xhr.responseJSON.errors[firstKey][0] || errorMsg;
                }
                $editAlert.removeClass('d-none').text(errorMsg);
            },
            complete: function () {
                $btnSubmitEdit.prop('disabled', false);
                $btnSubmitEditText.text('Update Mapping');
            }
        });
    });

    // 10. View Mapping Modal Handler
    $(document).on('click', '.btn-view-mapping', function () {
        const id = parseInt($(this).data('id'), 10);
        const mapping = allFetchedMappings.find(function (m) { return m.id === id; });
        if (!mapping) return;

        $('#viewMappingId').text(`#${mapping.id}`);
        $('#viewMappingUserName').text(mapping.userName || 'Unknown User');
        $('#viewMappingUserEmail').text(mapping.userEmail || '—');
        $('#viewMappingRoleName').text(mapping.roleName || 'Unassigned');

        if (viewModalInstance) {
            viewModalInstance.show();
        }
    });

    // 9. Delete Mapping Handlers
    $(document).on('click', '.btn-delete-mapping', function () {
        const id = parseInt($(this).data('id'), 10);
        const mapping = allFetchedMappings.find(function (m) { return m.id === id; });
        if (!mapping) return;

        pendingDeleteMappingId = id;
        $('#deleteMappingTargetUser').text(mapping.userName || 'Unknown User');
        $('#deleteMappingTargetRole').text(mapping.roleName || 'Unassigned');
        $('#deleteMappingTargetId').text(`#${mapping.id}`);

        if (deleteModalInstance) {
            deleteModalInstance.show();
        }
    });

    $btnConfirmDelete.on('click', function () {
        if (!pendingDeleteMappingId) return;

        $btnConfirmDelete.prop('disabled', true);
        $btnConfirmDeleteText.text('Deleting...');

        const token = getAuthToken();
        const headers = { 'Accept': 'application/json' };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        $.ajax({
            url: `${BASE_MAPPING_URL}/${pendingDeleteMappingId}`,
            type: 'DELETE',
            headers: headers,
            dataType: 'json',
            success: function (res) {
                if (deleteModalInstance) {
                    deleteModalInstance.hide();
                }

                if (res && res.succeeded === false) {
                    showToast(res.message || 'Failed to delete user role mapping.', false);
                    return;
                }

                const successMsg = (res && res.message) ? res.message : 'User role mapping deleted successfully.';
                showToast(successMsg, true);

                if (allFetchedMappings.length === 1 && currentPageNumber > 1) {
                    currentPageNumber--;
                }
                loadMappings();
            },
            error: function (xhr) {
                if (deleteModalInstance) {
                    deleteModalInstance.hide();
                }
                let errorMsg = 'Failed to delete user role mapping.';
                if (xhr.status === 401) {
                    errorMsg = 'Session expired or unauthorized. Please re-login.';
                } else if (xhr.responseJSON && xhr.responseJSON.message) {
                    errorMsg = xhr.responseJSON.message;
                }
                showToast(errorMsg, false);
            },
            complete: function () {
                $btnConfirmDelete.prop('disabled', false);
                $btnConfirmDeleteText.text('Delete Mapping');
                pendingDeleteMappingId = null;
            }
        });
    });

    // Initial Load
    loadMappings();
});
