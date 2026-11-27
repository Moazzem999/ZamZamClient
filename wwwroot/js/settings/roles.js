/**
 * ZamZam Trims (BD) Limited - Settings Roles Management (roles.js)
 * ------------------------------------------------------------------------
 * Handles fetching, searching, pagination, and viewing system roles.
 * API Endpoint:
 *   GET {ApiBaseUrl}/api/Role/GetAll?SearchTerm={term}&PageNumber={page}&PageSize={size}
 */

$(function () {
    'use strict';

    // 1. Configuration & DOM Elements
    const $container = $('#rolesPageContainer');
    let apiBaseUrl = ($container.data('api-base-url') || 'https://localhost:7148').replace(/\/+$/, '');

    // Mixed content safeguard
    if (window.location.protocol === 'https:' && apiBaseUrl.startsWith('http://localhost:')) {
        apiBaseUrl = apiBaseUrl.replace('http://localhost:', 'https://localhost:');
    }

    const GET_ALL_URL = `${apiBaseUrl}/api/Role/GetAll`;
    const BASE_ROLE_URL = `${apiBaseUrl}/api/Role`;

    // Table & States
    const $table = $('#rolesTable');
    const $tableBody = $('#rolesTableBody');
    const $emptyState = $('#tableEmptyState');
    const $loadingState = $('#tableLoadingState');
    const $noResultsState = $('#tableNoResultsState');
    const $errorState = $('#tableErrorState');
    const $errorMessageText = $('#errorMessageText');
    const $tableCountSummary = $('#tableCountSummary');
    const $paginationNav = $('#rolesPaginationNav');
    const $paginationUl = $('#rolesPaginationUl');

    // Controls
    const $searchInput = $('#searchRoleInput');
    const $searchClearBtn = $('#searchClearBtn');
    const $btnSearchSubmit = $('#btnSearchSubmit');
    const $pageSizeFilter = $('#filterPageSize');
    const $btnResetFilters = $('#btnResetFilters');
    const $btnRetry = $('#btnRetryRoles');

    // Modals & Toast
    const $createModalEl = $('#createRoleModal');
    let createModalInstance = null;
    if ($createModalEl.length && typeof bootstrap !== 'undefined') {
        createModalInstance = new bootstrap.Modal($createModalEl[0]);
    }

    const $btnOpenCreate = $('#btnOpenCreateRoleModal');
    const $createForm = $('#createRoleForm');
    const $createAlert = $('#createRoleAlert');
    const $createName = $('#createRoleName');
    const $createDescription = $('#createRoleDescription');
    const $btnSubmitCreate = $('#btnSubmitCreateRole');
    const $btnSubmitCreateText = $('#btnSubmitCreateText');

    const $editModalEl = $('#editRoleModal');
    let editModalInstance = null;
    if ($editModalEl.length && typeof bootstrap !== 'undefined') {
        editModalInstance = new bootstrap.Modal($editModalEl[0]);
    }

    const $editForm = $('#editRoleForm');
    const $editAlert = $('#editRoleAlert');
    const $editId = $('#editRoleId');
    const $editName = $('#editRoleName');
    const $editDescription = $('#editRoleDescription');
    const $btnSubmitEdit = $('#btnSubmitEditRole');
    const $btnSubmitEditText = $('#btnSubmitEditText');

    const $viewModalEl = $('#viewRoleModal');
    let viewModalInstance = null;
    if ($viewModalEl.length && typeof bootstrap !== 'undefined') {
        viewModalInstance = new bootstrap.Modal($viewModalEl[0]);
    }

    const $deleteModalEl = $('#deleteRoleModal');
    let deleteModalInstance = null;
    if ($deleteModalEl.length && typeof bootstrap !== 'undefined') {
        deleteModalInstance = new bootstrap.Modal($deleteModalEl[0]);
    }

    const $btnConfirmDelete = $('#btnConfirmDeleteRole');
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
    let allFetchedRoles = [];
    let currentTotalCount = 0;
    let currentTotalPages = 1;
    let hasPreviousPage = false;
    let hasNextPage = false;
    let isFetching = false;
    let pendingDeleteRoleId = null;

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

    // 3. Load Roles from API
    function loadRoles() {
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

                    allFetchedRoles = items;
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
                        renderRolesTable(items);
                        renderPaginationControls();
                    }
                } else if (Array.isArray(response)) {
                    allFetchedRoles = response;
                    currentTotalCount = response.length;
                    currentTotalPages = Math.max(1, Math.ceil(currentTotalCount / currentPageSize));
                    hasPreviousPage = currentPageNumber > 1;
                    hasNextPage = currentPageNumber < currentTotalPages;

                    if (response.length === 0) {
                        showState(currentSearchTerm ? 'no-results' : 'empty');
                        $tableCountSummary.text('Showing 0 to 0 of 0 entries');
                    } else {
                        showState('normal');
                        renderRolesTable(response);
                        renderPaginationControls();
                    }
                } else {
                    showState('empty');
                    $tableCountSummary.text('Showing 0 to 0 of 0 entries');
                }
            },
            error: function (xhr, status, error) {
                console.error('[Roles] Load error:', status, error, xhr);
                let msg = 'Failed to fetch roles from the server. Please verify your connection or API status.';
                if (xhr.status === 401) {
                    msg = 'Session expired or unauthorized. Please re-login to access roles.';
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
    function renderRolesTable(items) {
        $tableBody.empty();

        items.forEach(function (role) {
            const safeName = escapeHtml(role.name || 'Unnamed Role');
            const safeDesc = role.description ? escapeHtml(role.description) : '<span class="text-muted fst-italic">No description</span>';

            const rowHtml = `
                <tr data-id="${role.id}">
                    <td>
                        <span class="role-id-pill">#${role.id}</span>
                    </td>
                    <td>
                        <div class="d-flex align-items-center gap-2">
                            <div class="role-icon-avatar">
                                <i class="bi bi-shield-lock-fill"></i>
                            </div>
                            <div>
                                <h6 class="role-name-text mb-0">${safeName}</h6>
                            </div>
                        </div>
                    </td>
                    <td>${safeDesc}</td>
                    <td class="text-end">
                        <div class="roles-actions-group">
                            <button type="button"
                                    class="btn-action-icon btn-action-view btn-view-role"
                                    data-id="${role.id}"
                                    title="View Role Details">
                                <i class="bi bi-eye"></i>
                            </button>
                            <button type="button"
                                    class="btn-action-icon btn-action-edit btn-edit-role"
                                    data-id="${role.id}"
                                    title="Update Role">
                                <i class="bi bi-pencil-square"></i>
                            </button>
                            <button type="button"
                                    class="btn-action-icon btn-action-delete btn-delete-role"
                                    data-id="${role.id}"
                                    title="Delete Role">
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
            loadRoles();
        }
    });

    $(document).on('click', '#btnPagePrev', function () {
        if (currentPageNumber > 1) {
            currentPageNumber--;
            loadRoles();
        }
    });

    $(document).on('click', '#btnPageNext', function () {
        if (currentPageNumber < currentTotalPages) {
            currentPageNumber++;
            loadRoles();
        }
    });

    // 7. Search & Filter Handlers
    function executeSearch() {
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        currentSearchTerm = $searchInput.val().trim();
        currentPageNumber = 1;
        loadRoles();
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
            loadRoles();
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
            loadRoles();
        }
    });

    $pageSizeFilter.on('change', function () {
        currentPageSize = parseInt($(this).val(), 10) || 10;
        currentPageNumber = 1;
        loadRoles();
    });

    $btnResetFilters.on('click', function () {
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        $searchInput.val('');
        $searchClearBtn.hide();
        currentSearchTerm = '';
        currentPageSize = 10;
        $pageSizeFilter.val('10');
        currentPageNumber = 1;
        loadRoles();
    });

    $btnRetry.on('click', function () {
        loadRoles();
    });

    // 8. Create Role Handlers
    $btnOpenCreate.on('click', function () {
        $createAlert.addClass('d-none').text('');
        $createName.val('');
        $createDescription.val('');
        if (createModalInstance) {
            createModalInstance.show();
            setTimeout(function () { $createName.trigger('focus'); }, 200);
        }
    });

    $createForm.on('submit', function (e) {
        e.preventDefault();
        $createAlert.addClass('d-none').text('');

        const name = $createName.val().trim();
        const description = $createDescription.val().trim();

        if (!name) {
            $createAlert.removeClass('d-none').text('Please enter a role name.');
            $createName.trigger('focus');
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
            name: name,
            description: description
        };

        $.ajax({
            url: BASE_ROLE_URL,
            type: 'POST',
            data: JSON.stringify(payload),
            headers: headers,
            dataType: 'json',
            success: function (res) {
                if (res && res.succeeded === false) {
                    $createAlert.removeClass('d-none').text(res.message || 'Failed to create role.');
                    return;
                }
                if (createModalInstance) {
                    createModalInstance.hide();
                }
                const successMsg = (res && res.message) ? res.message : 'Role created successfully.';
                showToast(successMsg, true);
                currentPageNumber = 1;
                loadRoles();
            },
            error: function (xhr) {
                let errorMsg = 'Failed to create role.';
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
                $btnSubmitCreateText.text('Save Role');
            }
        });
    });

    // 9. Update Role Handlers
    $(document).on('click', '.btn-edit-role', function () {
        const id = parseInt($(this).data('id'), 10);
        const role = allFetchedRoles.find(function (r) { return r.id === id; });
        if (!role) return;

        $editAlert.addClass('d-none').text('');
        $editId.val(role.id);
        $editName.val(role.name || '');
        $editDescription.val(role.description || '');

        if (editModalInstance) {
            editModalInstance.show();
            setTimeout(function () { $editName.trigger('focus'); }, 200);
        }
    });

    $editForm.on('submit', function (e) {
        e.preventDefault();
        $editAlert.addClass('d-none').text('');

        const id = parseInt($editId.val(), 10);
        const name = $editName.val().trim();
        const description = $editDescription.val().trim();

        if (!name) {
            $editAlert.removeClass('d-none').text('Please enter a role name.');
            $editName.trigger('focus');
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
            name: name,
            description: description
        };

        $.ajax({
            url: BASE_ROLE_URL,
            type: 'PUT',
            data: JSON.stringify(payload),
            headers: headers,
            dataType: 'json',
            success: function (res) {
                if (res && res.succeeded === false) {
                    $editAlert.removeClass('d-none').text(res.message || 'Failed to update role.');
                    return;
                }
                if (editModalInstance) {
                    editModalInstance.hide();
                }
                const successMsg = (res && res.message) ? res.message : 'Role updated successfully.';
                showToast(successMsg, true);
                loadRoles();
            },
            error: function (xhr) {
                let errorMsg = 'Failed to update role.';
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
                $btnSubmitEditText.text('Update Role');
            }
        });
    });

    // 10. View Role Modal Handler
    $(document).on('click', '.btn-view-role', function () {
        const id = parseInt($(this).data('id'), 10);
        const role = allFetchedRoles.find(function (r) { return r.id === id; });
        if (!role) return;

        $('#viewRoleId').text(`#${role.id}`);
        $('#viewRoleName').text(role.name || 'Unnamed Role');
        $('#viewRoleDescription').text(role.description || 'No description provided');

        if (viewModalInstance) {
            viewModalInstance.show();
        }
    });

    // 9. Delete Role Handlers
    $(document).on('click', '.btn-delete-role', function () {
        const id = parseInt($(this).data('id'), 10);
        const role = allFetchedRoles.find(function (r) { return r.id === id; });
        if (!role) return;

        pendingDeleteRoleId = id;
        $('#deleteRoleTargetName').text(role.name || 'Unnamed Role');
        $('#deleteRoleTargetId').text(`#${role.id}`);

        if (deleteModalInstance) {
            deleteModalInstance.show();
        }
    });

    $btnConfirmDelete.on('click', function () {
        if (!pendingDeleteRoleId) return;

        $btnConfirmDelete.prop('disabled', true);
        $btnConfirmDeleteText.text('Deleting...');

        const token = getAuthToken();
        const headers = { 'Accept': 'application/json' };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        $.ajax({
            url: `${BASE_ROLE_URL}/${pendingDeleteRoleId}`,
            type: 'DELETE',
            headers: headers,
            dataType: 'json',
            success: function (res) {
                if (deleteModalInstance) {
                    deleteModalInstance.hide();
                }

                if (res && res.succeeded === false) {
                    showToast(res.message || 'Failed to delete role.', false);
                    return;
                }

                const successMsg = (res && res.message) ? res.message : 'Role deleted successfully.';
                showToast(successMsg, true);

                if (allFetchedRoles.length === 1 && currentPageNumber > 1) {
                    currentPageNumber--;
                }
                loadRoles();
            },
            error: function (xhr) {
                if (deleteModalInstance) {
                    deleteModalInstance.hide();
                }
                let errorMsg = 'Failed to delete role.';
                if (xhr.status === 401) {
                    errorMsg = 'Session expired or unauthorized. Please re-login.';
                } else if (xhr.responseJSON && xhr.responseJSON.message) {
                    errorMsg = xhr.responseJSON.message;
                }
                showToast(errorMsg, false);
            },
            complete: function () {
                $btnConfirmDelete.prop('disabled', false);
                $btnConfirmDeleteText.text('Delete Role');
                pendingDeleteRoleId = null;
            }
        });
    });

    // Initial Load
    loadRoles();
});
