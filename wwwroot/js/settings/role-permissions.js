/**
 * ZamZam Trims (BD) Limited - Settings RolePermissions Management (role-permissions.js)
 * --------------------------------------------------------------------------------------
 * Handles searching/selecting a role and loading its SecurityMenu permission matrix.
 * API Endpoints:
 *   GET {ApiBaseUrl}/api/Role/GetAllRoles (fallback: /api/Role/GetAll)
 *   GET {ApiBaseUrl}/api/SecurityManu/GetAllSecurityManus
 *   GET {ApiBaseUrl}/api/SecurityRolePermission/GetAllByRoleId/{roleId}
 */

$(function () {
    'use strict';

    // 1. Configuration & DOM Elements
    const $container = $('#rolePermissionsPageContainer');
    let apiBaseUrl = ($container.data('api-base-url') || 'https://localhost:7148').replace(/\/+$/, '');

    // Mixed content safeguard
    if (window.location.protocol === 'https:' && apiBaseUrl.startsWith('http://localhost:')) {
        apiBaseUrl = apiBaseUrl.replace('http://localhost:', 'https://localhost:');
    }

    const GET_ALL_ROLES_URL = `${apiBaseUrl}/api/Role/GetAllRoles`;
    const GET_ALL_ROLES_FALLBACK_URL = `${apiBaseUrl}/api/Role/GetAll`;
    const GET_ALL_SECURITY_MANUS_URL = `${apiBaseUrl}/api/SecurityManu/GetAllSecurityManus`;
    const GET_PERMISSIONS_BY_ROLE_URL = `${apiBaseUrl}/api/SecurityRolePermission/GetAllByRoleId`;
    const BASE_ROLE_PERMISSION_URL = `${apiBaseUrl}/api/SecurityRolePermission`;

    // Role Combobox Elements
    const $roleCombobox = $('#roleSearchCombobox');
    const $selectedRoleId = $('#selectedRoleId');
    const $roleSearchInput = $('#roleSearchInput');
    const $clearRoleSearchBtn = $('#clearRoleSearchBtn');
    const $roleDropdown = $('#roleSearchDropdown');
    const $selectedRoleBadgeWrap = $('#selectedRoleBadgeWrap');
    const $selectedRoleBadgeText = $('#selectedRoleBadgeText');

    // Table & State Elements
    const $table = $('#rolePermissionsTable');
    const $tableBody = $('#rolePermissionsTableBody');
    const $selectRoleState = $('#tableSelectRoleState');
    const $loadingState = $('#tableLoadingState');
    const $errorState = $('#tableErrorState');
    const $emptyState = $('#tableEmptyState');
    const $errorMessageText = $('#errorMessageText');
    const $btnRetry = $('#btnRetryPermissions');
    const $form = $('#rolePermissionsForm');
    const $footer = $('#rolePermissionsFooter');
    const $modeHint = $('#rolePermissionsModeHint');
    const $btnSave = $('#btnSaveRolePermissions');
    const $btnSaveText = $('#btnSaveRolePermissionsText');
    const $btnUpdate = $('#btnUpdateRolePermissions');
    const $btnUpdateText = $('#btnUpdateRolePermissionsText');
    const $selectAllWrap = $('#selectAllPermissionsWrap');
    const $chkSelectAll = $('#chkSelectAllPermissions');

    const $toastEl = $('#dashToast');
    let toastInstance = null;
    if ($toastEl.length && typeof bootstrap !== 'undefined') {
        toastInstance = new bootstrap.Toast($toastEl[0], { delay: 3500 });
    }
    const $toastMessage = $('#dashToastMessage');

    // State
    let rolesList = [];
    let filteredRoles = [];
    let highlightedRoleIndex = -1;
    let currentRole = null;
    let hasExistingPermissions = false;
    const expandedParentIds = new Set();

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

    function getAuthHeaders() {
        const headers = { 'Accept': 'application/json' };
        const token = getAuthToken();
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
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
        $selectRoleState.addClass('d-none');
        $loadingState.addClass('d-none');
        $errorState.addClass('d-none');
        $emptyState.addClass('d-none');
        $table.addClass('d-none');
        $footer.addClass('d-none');
        $selectAllWrap.addClass('d-none');

        switch (state) {
            case 'select-role':
                $selectRoleState.removeClass('d-none');
                break;
            case 'loading':
                $loadingState.removeClass('d-none');
                break;
            case 'error':
                $errorState.removeClass('d-none');
                break;
            case 'empty':
                $emptyState.removeClass('d-none');
                break;
            case 'normal':
                $table.removeClass('d-none');
                $footer.removeClass('d-none');
                $selectAllWrap.removeClass('d-none');
                break;
        }
    }

    function syncSelectAllCheckbox() {
        const $allBoxes = $tableBody.find('.perm-checkbox');
        const total = $allBoxes.length;
        const checkedCount = $allBoxes.filter(':checked').length;

        if (total === 0 || checkedCount === 0) {
            $chkSelectAll.prop('checked', false).prop('indeterminate', false);
        } else if (checkedCount === total) {
            $chkSelectAll.prop('checked', true).prop('indeterminate', false);
        } else {
            $chkSelectAll.prop('checked', false).prop('indeterminate', true);
        }
    }

    function updateActionButtonMode(hasExisting) {
        hasExistingPermissions = hasExisting;
        if (hasExisting) {
            $btnSave.addClass('d-none');
            $btnUpdate.removeClass('d-none');
            $modeHint.text('Existing permissions loaded. Click Update Permissions to save changes.');
        } else {
            $btnUpdate.addClass('d-none');
            $btnSave.removeClass('d-none');
            $modeHint.text('No permissions saved for this role yet. Select permissions and click Save Permissions.');
        }
    }

    // 3. Role Search Combobox
    function extractRolesArray(res) {
        if (res && res.succeeded !== false && res.data) {
            if (Array.isArray(res.data)) return res.data;
            if (Array.isArray(res.data.items)) return res.data.items;
        }
        if (Array.isArray(res)) return res;
        return [];
    }

    function loadRoles() {
        const headers = getAuthHeaders();

        $.ajax({
            url: GET_ALL_ROLES_URL,
            type: 'GET',
            dataType: 'json',
            headers: headers,
            cache: false,
            success: function (res) {
                rolesList = extractRolesArray(res);
                if ($roleDropdown.hasClass('show')) {
                    renderRoleDropdown($roleSearchInput.val());
                }
            },
            error: function () {
                $.ajax({
                    url: GET_ALL_ROLES_FALLBACK_URL,
                    type: 'GET',
                    data: { PageNumber: 1, PageSize: 200 },
                    dataType: 'json',
                    headers: headers,
                    cache: false,
                    success: function (res) {
                        rolesList = extractRolesArray(res);
                        if ($roleDropdown.hasClass('show')) {
                            renderRoleDropdown($roleSearchInput.val());
                        }
                    },
                    error: function (xhr) {
                        console.error('[RolePermissions] Failed to load roles:', xhr);
                        rolesList = [];
                    }
                });
            }
        });
    }

    function renderRoleDropdown(filterText) {
        const query = (filterText || '').trim().toLowerCase();
        filteredRoles = rolesList.filter(function (role) {
            const name = (role.name || '').toLowerCase();
            return !query || name.includes(query);
        });

        highlightedRoleIndex = filteredRoles.length > 0 ? 0 : -1;
        $roleDropdown.empty();

        if (filteredRoles.length === 0) {
            $roleDropdown.append('<li class="role-empty">No matching roles found</li>');
            return;
        }

        const selectedId = $selectedRoleId.val();
        filteredRoles.forEach(function (role, idx) {
            const isSelected = String(role.id) === String(selectedId);
            const isActive = idx === highlightedRoleIndex;
            $roleDropdown.append(`
                <li class="role-option ${isActive ? 'active' : ''} ${isSelected ? 'selected' : ''}"
                    data-index="${idx}"
                    data-id="${role.id}"
                    role="option"
                    aria-selected="${isSelected ? 'true' : 'false'}">
                    <span class="d-flex align-items-center gap-2">
                        <i class="bi bi-shield-lock text-primary"></i>
                        <span>${escapeHtml(role.name || 'Unnamed Role')}</span>
                    </span>
                    <span class="text-muted small">#${role.id}</span>
                </li>
            `);
        });
    }

    function openRoleDropdown() {
        renderRoleDropdown($roleSearchInput.val());
        $roleDropdown.addClass('show');
        $roleSearchInput.attr('aria-expanded', 'true');
    }

    function closeRoleDropdown() {
        $roleDropdown.removeClass('show');
        $roleSearchInput.attr('aria-expanded', 'false');
        highlightedRoleIndex = -1;
    }

    function updateRoleHighlight() {
        const $options = $roleDropdown.find('.role-option');
        $options.removeClass('active');
        if (highlightedRoleIndex >= 0 && highlightedRoleIndex < $options.length) {
            const $active = $options.eq(highlightedRoleIndex);
            $active.addClass('active');
            $active[0].scrollIntoView({ block: 'nearest' });
        }
    }

    function selectRole(role) {
        if (!role) return;
        currentRole = role;
        $selectedRoleId.val(role.id);
        $roleSearchInput.val(role.name || '');
        $clearRoleSearchBtn.show();
        $selectedRoleBadgeText.text(`${role.name || 'Role'} (#${role.id})`);
        $selectedRoleBadgeWrap.removeClass('d-none');
        closeRoleDropdown();
        loadRolePermissionMatrix(role.id);
    }

    function clearSelectedRole() {
        currentRole = null;
        $selectedRoleId.val('');
        $roleSearchInput.val('');
        $clearRoleSearchBtn.hide();
        $selectedRoleBadgeWrap.addClass('d-none');
        $tableBody.empty();
        showState('select-role');
    }

    $roleSearchInput.on('focus', function () {
        openRoleDropdown();
    });

    $roleSearchInput.on('input', function () {
        const val = $(this).val();
        if (val.trim().length > 0) {
            $clearRoleSearchBtn.show();
        } else {
            $clearRoleSearchBtn.hide();
        }
        openRoleDropdown();
    });

    $roleSearchInput.on('keydown', function (e) {
        const isOpen = $roleDropdown.hasClass('show');

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!isOpen) {
                openRoleDropdown();
                return;
            }
            if (filteredRoles.length > 0) {
                highlightedRoleIndex = (highlightedRoleIndex + 1) % filteredRoles.length;
                updateRoleHighlight();
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (!isOpen) {
                openRoleDropdown();
                return;
            }
            if (filteredRoles.length > 0) {
                highlightedRoleIndex = (highlightedRoleIndex - 1 + filteredRoles.length) % filteredRoles.length;
                updateRoleHighlight();
            }
        } else if (e.key === 'Enter') {
            if (isOpen && highlightedRoleIndex >= 0 && highlightedRoleIndex < filteredRoles.length) {
                e.preventDefault();
                selectRole(filteredRoles[highlightedRoleIndex]);
            }
        } else if (e.key === 'Escape') {
            if (isOpen) {
                e.preventDefault();
                closeRoleDropdown();
            }
        }
    });

    $roleDropdown.on('mousedown', '.role-option', function (e) {
        e.preventDefault();
        const idx = parseInt($(this).data('index'), 10);
        if (!isNaN(idx) && filteredRoles[idx]) {
            selectRole(filteredRoles[idx]);
        }
    });

    $clearRoleSearchBtn.on('click', function () {
        clearSelectedRole();
        $roleSearchInput.trigger('focus');
        openRoleDropdown();
    });

    $(document).on('click', function (e) {
        if (!$roleCombobox.is(e.target) && $roleCombobox.has(e.target).length === 0) {
            closeRoleDropdown();
        }
    });

    // 4. Load Menus & Role Permissions Together
    function loadRolePermissionMatrix(roleId) {
        if (!roleId) {
            showState('select-role');
            return;
        }

        showState('loading');
        $tableBody.empty();

        const headers = getAuthHeaders();

        const menusReq = $.ajax({
            url: GET_ALL_SECURITY_MANUS_URL,
            type: 'GET',
            dataType: 'json',
            headers: headers,
            cache: false,
            timeout: 15000
        });

        const permsReq = $.ajax({
            url: `${GET_PERMISSIONS_BY_ROLE_URL}/${roleId}`,
            type: 'GET',
            dataType: 'json',
            headers: headers,
            cache: false,
            timeout: 15000
        });

        $.when(menusReq, permsReq)
            .done(function (menusResult, permsResult) {
                const menusRes = menusResult[0];
                const permsRes = permsResult[0];

                const menus = (menusRes && menusRes.succeeded !== false && Array.isArray(menusRes.data))
                    ? menusRes.data
                    : (Array.isArray(menusRes) ? menusRes : []);

                const permissions = (permsRes && permsRes.succeeded !== false && Array.isArray(permsRes.data))
                    ? permsRes.data
                    : (Array.isArray(permsRes) ? permsRes : []);

                if (menus.length === 0) {
                    showState('empty');
                    return;
                }

                const permByMenuId = {};
                permissions.forEach(function (p) {
                    if (p && p.securityManuId != null) {
                        permByMenuId[p.securityManuId] = p;
                    }
                });

                updateActionButtonMode(permissions.length > 0);
                renderPermissionsTable(menus, permByMenuId);
                syncSelectAllCheckbox();
                showState('normal');
            })
            .fail(function (xhr) {
                console.error('[RolePermissions] Load matrix error:', xhr);
                let msg = 'Failed to fetch menus or role permissions from the server.';
                if (xhr && xhr.status === 401) {
                    msg = 'Session expired or unauthorized. Please re-login to access RolePermissions.';
                } else if (xhr && xhr.responseJSON && xhr.responseJSON.message) {
                    msg = xhr.responseJSON.message;
                }
                $errorMessageText.text(msg);
                showState('error');
            });
    }

    // 5. Render Permission Matrix Table
    function buildPermissionRowHtml(menu, perm, options) {
        const opts = options || {};
        const isParentRow = menu.parentManuId === null || menu.parentManuId === undefined;
        const childCount = opts.childCount || 0;
        const isCollapsed = opts.isCollapsed || false;
        const isHiddenChild = opts.isHiddenChild || false;

        const safeName = escapeHtml(menu.manuName || 'Unnamed Menu');
        const safeIcon = sanitizeIconClass(menu.icon);

        const isView = Boolean(perm && perm.isView);
        const isInsert = Boolean(perm && perm.isInsert);
        const isModify = Boolean(perm && perm.isModify);
        const isDelete = Boolean(perm && perm.isDelete);
        const isReport = Boolean(perm && perm.isReport);

        const rowClasses = [];
        if (isParentRow) {
            rowClasses.push('roleperm-parent-row');
            if (childCount > 0) {
                rowClasses.push('is-collapsible');
                if (isCollapsed) rowClasses.push('is-collapsed');
            }
        } else if (opts.isGroupedChild) {
            rowClasses.push('roleperm-child-row');
        }

        const toggleBtnHtml = (isParentRow && childCount > 0)
            ? `<button type="button" class="roleperm-collapse-btn" data-parent-id="${menu.id}" title="Toggle submenus" aria-expanded="${isCollapsed ? 'false' : 'true'}">
                   <i class="bi bi-chevron-down"></i>
               </button>`
            : '';

        const childCountBadgeHtml = (isParentRow && childCount > 0)
            ? `<span class="roleperm-child-count-badge">${childCount} ${childCount === 1 ? 'submenu' : 'submenus'}</span>`
            : '';

        const parentAttr = (!isParentRow && opts.isGroupedChild)
            ? `data-parent-id="${menu.parentManuId}"`
            : '';

        const displayStyle = isHiddenChild ? 'style="display: none;"' : '';

        const actionCheckboxesHtml = isParentRow
            ? `<td class="text-center"></td>
               <td class="text-center"></td>
               <td class="text-center"></td>
               <td class="text-center"></td>`
            : `<td class="text-center">
                   <input type="checkbox" class="form-check-input perm-checkbox perm-insert" data-menu-id="${menu.id}" ${isInsert ? 'checked' : ''} />
               </td>
               <td class="text-center">
                   <input type="checkbox" class="form-check-input perm-checkbox perm-modify" data-menu-id="${menu.id}" ${isModify ? 'checked' : ''} />
               </td>
               <td class="text-center">
                   <input type="checkbox" class="form-check-input perm-checkbox perm-delete" data-menu-id="${menu.id}" ${isDelete ? 'checked' : ''} />
               </td>
               <td class="text-center">
                   <input type="checkbox" class="form-check-input perm-checkbox perm-report" data-menu-id="${menu.id}" ${isReport ? 'checked' : ''} />
               </td>`;

        const permId = perm && perm.id ? perm.id : 0;

        return `
            <tr data-menu-id="${menu.id}" data-perm-id="${permId}" ${parentAttr} class="${rowClasses.join(' ')}" ${displayStyle}>
                <td>
                    <div class="d-flex align-items-center gap-2">
                        ${toggleBtnHtml}
                        <div class="roleperm-icon-avatar">
                            <i class="${safeIcon}"></i>
                        </div>
                        <div class="d-flex align-items-center flex-wrap">
                            <span class="roleperm-name-text">${safeName}</span>
                            ${childCountBadgeHtml}
                        </div>
                    </div>
                </td>
                <td class="text-center">
                    <input type="checkbox" class="form-check-input perm-checkbox perm-view" data-menu-id="${menu.id}" ${isView ? 'checked' : ''} />
                </td>
                ${actionCheckboxesHtml}
            </tr>
        `;
    }

    function renderPermissionsTable(menus, permByMenuId) {
        $tableBody.empty();

        const sortedMenus = menus.slice().sort(function (a, b) {
            return (a.sort || 0) - (b.sort || 0);
        });

        const parentIds = new Set();
        const childrenByParentId = {};

        sortedMenus.forEach(function (m) {
            if (m.parentManuId === null || m.parentManuId === undefined) {
                parentIds.add(m.id);
            }
        });

        sortedMenus.forEach(function (m) {
            if (m.parentManuId !== null && m.parentManuId !== undefined && parentIds.has(m.parentManuId)) {
                if (!childrenByParentId[m.parentManuId]) {
                    childrenByParentId[m.parentManuId] = [];
                }
                childrenByParentId[m.parentManuId].push(m);
            }
        });

        sortedMenus.forEach(function (menu) {
            const isParentRow = menu.parentManuId === null || menu.parentManuId === undefined;
            if (isParentRow) {
                const children = childrenByParentId[menu.id] || [];
                const isExpanded = expandedParentIds.has(menu.id);
                const isCollapsed = !isExpanded;
                $tableBody.append(buildPermissionRowHtml(menu, permByMenuId[menu.id], {
                    childCount: children.length,
                    isCollapsed: isCollapsed
                }));

                children.forEach(function (child) {
                    $tableBody.append(buildPermissionRowHtml(child, permByMenuId[child.id], {
                        isGroupedChild: true,
                        isHiddenChild: isCollapsed
                    }));
                });
            } else if (!parentIds.has(menu.parentManuId)) {
                $tableBody.append(buildPermissionRowHtml(menu, permByMenuId[menu.id]));
            }
        });
    }

    // Parent row collapse / expand toggle (only when clicking toggle button or menu name cell)
    $(document).on('click', '.roleperm-collapse-btn', function (e) {
        e.stopPropagation();
        const $row = $(this).closest('tr.roleperm-parent-row');
        const parentId = parseInt($row.data('menu-id'), 10);
        if (!parentId) return;

        const $children = $tableBody.find(`tr.roleperm-child-row[data-parent-id="${parentId}"]`);
        const $btn = $row.find('.roleperm-collapse-btn');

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

    // Sync submenu checkboxes (IsView <-> other permissions) and parent menu IsView
    $(document).on('change', 'tr.roleperm-child-row .perm-checkbox', function () {
        const $target = $(this);
        const $childRow = $target.closest('tr.roleperm-child-row');

        if ($target.hasClass('perm-view')) {
            if (!$target.is(':checked')) {
                $childRow.find('.perm-insert, .perm-modify, .perm-delete, .perm-report').prop('checked', false);
            }
        } else if ($target.is(':checked')) {
            $childRow.find('.perm-view').prop('checked', true);
        }

        const parentId = $childRow.data('parent-id');
        if (parentId) {
            const anyChildChecked = $tableBody
                .find(`tr.roleperm-child-row[data-parent-id="${parentId}"] .perm-checkbox:checked`)
                .length > 0;

            $tableBody
                .find(`tr.roleperm-parent-row[data-menu-id="${parentId}"] .perm-view`)
                .prop('checked', anyChildChecked);
        }

        syncSelectAllCheckbox();
    });

    // When parent menu IsView is unchecked, auto-uncheck all checkboxes in its submenus
    $(document).on('change', 'tr.roleperm-parent-row .perm-view', function () {
        if ($(this).is(':checked')) return;

        const parentId = $(this).closest('tr.roleperm-parent-row').data('menu-id');
        if (!parentId) return;

        $tableBody
            .find(`tr.roleperm-child-row[data-parent-id="${parentId}"] .perm-checkbox`)
            .prop('checked', false);

        syncSelectAllCheckbox();
    });

    // Select All toggle & state sync
    $chkSelectAll.on('change', function () {
        const isChecked = $(this).is(':checked');
        $(this).prop('indeterminate', false);
        $tableBody.find('.perm-checkbox').prop('checked', isChecked);
    });

    $(document).on('change', '#rolePermissionsTableBody .perm-checkbox', function () {
        syncSelectAllCheckbox();
    });

    $btnRetry.on('click', function () {
        if (currentRole && currentRole.id) {
            loadRolePermissionMatrix(currentRole.id);
        }
    });

    // 6. Save / Update Role Permissions
    $form.on('submit', function (e) {
        e.preventDefault();
        if (!currentRole || !currentRole.id) {
            showToast('Please select a role first.', false);
            return;
        }

        const roleId = currentRole.id;
        const payload = [];

        $tableBody.find('tr[data-menu-id]').each(function () {
            const $row = $(this);
            const menuId = parseInt($row.data('menu-id'), 10);
            const permId = parseInt($row.data('perm-id'), 10) || 0;
            const isView = $row.find('.perm-view').is(':checked');
            const isInsert = $row.find('.perm-insert').is(':checked');
            const isModify = $row.find('.perm-modify').is(':checked');
            const isDelete = $row.find('.perm-delete').is(':checked');
            const isReport = $row.find('.perm-report').is(':checked');

            if (permId > 0 || isView || isInsert || isModify || isDelete || isReport) {
                payload.push({
                    id: permId,
                    roleId: roleId,
                    securityManuId: menuId,
                    isView: isView,
                    isInsert: isInsert,
                    isModify: isModify,
                    isDelete: isDelete,
                    isReport: isReport
                });
            }
        });

        if (payload.length === 0) {
            showToast('Please select at least one permission before saving.', false);
            return;
        }

        const isUpdate = hasExistingPermissions;
        const $activeBtn = isUpdate ? $btnUpdate : $btnSave;
        const $activeText = isUpdate ? $btnUpdateText : $btnSaveText;
        const defaultText = isUpdate ? 'Update Permissions' : 'Save Permissions';

        $activeBtn.prop('disabled', true);
        $activeText.text(isUpdate ? 'Updating...' : 'Saving...');

        const headers = getAuthHeaders();
        headers['Content-Type'] = 'application/json';

        $.ajax({
            url: BASE_ROLE_PERMISSION_URL,
            type: isUpdate ? 'PUT' : 'POST',
            data: JSON.stringify(payload),
            headers: headers,
            dataType: 'json',
            success: function (res) {
                if (res && res.succeeded === false) {
                    showToast(res.message || 'Failed to save role permissions.', false);
                    return;
                }
                const successMsg = (res && res.message)
                    ? res.message
                    : (isUpdate ? 'Role permissions updated successfully.' : 'Role permissions saved successfully.');
                showToast(successMsg, true);
                loadRolePermissionMatrix(roleId);
            },
            error: function (xhr) {
                let errorMsg = isUpdate ? 'Failed to update role permissions.' : 'Failed to save role permissions.';
                if (xhr.status === 401) {
                    errorMsg = 'Session expired or unauthorized. Please re-login.';
                } else if (xhr.responseJSON && xhr.responseJSON.message) {
                    errorMsg = xhr.responseJSON.message;
                } else if (xhr.responseJSON && xhr.responseJSON.errors) {
                    const firstKey = Object.keys(xhr.responseJSON.errors)[0];
                    errorMsg = xhr.responseJSON.errors[firstKey][0] || errorMsg;
                }
                showToast(errorMsg, false);
            },
            complete: function () {
                $activeBtn.prop('disabled', false);
                $activeText.text(defaultText);
            }
        });
    });

    // Initial Load
    loadRoles();
});
