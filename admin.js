document.addEventListener('DOMContentLoaded', () => {
    fetchUsers();
    document.getElementById('logout-button').addEventListener('click', () => {
        localStorage.removeItem('token');
        window.location.href = '/login.html';
    });
    document.getElementById('page-principal').addEventListener('click', () => {
        window.location.href = '/index.html';
    });
});

async function fetchUsers() {
    try {
        const token = localStorage.getItem('token');
        if (!token) {
            window.location.href = '/login.html';
            return;
        }

        const response = await fetch('/admin/users', {
            headers: { 'Authorization': token }
        });

        if (response.ok) {
            const users = await response.json();
            renderUserList(users);
        } else {
            alert('No se pudieron obtener los usuarios. Inténtalo de nuevo.');
        }
    } catch (error) {
        console.error('Error fetching users:', error);
        alert('Se produjo un error al obtener los usuarios. Consulte la consola para obtener más información.');
    }
}

function renderUserList(users) {
    const userList = document.getElementById('user-list');
    userList.innerHTML = '';
    users.forEach(user => {
        const userItem = document.createElement('div');
        userItem.className = 'user-item';
        
        const controlButtonText = user.hasControl ? 'Quitar Control' : 'Otorgar Control';
        const approveButton = user.status === 'pending' ? `<button onclick="approveUser(${user.id})">Aprobar</button>` : '';
        const deleteButton = user.role !== 'admin' ? `<button onclick="deleteUser(${user.id})">Eliminar</button>` : '';

        userItem.innerHTML = `
            <span>${user.fullName} (${user.email}) - ${user.status}${user.hasControl ? ' <b>(Control)</b>' : ''}</span>
            <div>
                ${approveButton}
                <button onclick="toggleControl(${user.id})">${controlButtonText}</button>
                ${deleteButton}
            </div>
        `;
        userList.appendChild(userItem);
    });
}

async function approveUser(userId) {
    try {
        const token = localStorage.getItem('token');
        await fetch('/admin/approve', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': token
            },
            body: JSON.stringify({ userId })
        });
        fetchUsers();
    } catch (error) {
        console.error('Error approving user:', error);
        alert('Se produjo un error al aprobar al usuario. Consulte la consola para obtener más información.');
    }
}

async function toggleControl(userId) {
    try {
        const token = localStorage.getItem('token');
        await fetch('/admin/control', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': token
            },
            body: JSON.stringify({ userId })
        });
        fetchUsers();
    } catch (error) {
        console.error('Error toggling control:', error);
        alert('Se produjo un error al alternar el control. Consulta la consola para obtener más información.');
    }
}

async function deleteUser(userId) {
    if (confirm('¿Estás seguro de que deseas eliminar este usuario?')) {
        try {
            const token = localStorage.getItem('token');
            await fetch('/admin/delete', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token
                },
                body: JSON.stringify({ userId })
            });
            fetchUsers();
        } catch (error) {
            console.error('Error deleting user:', error);
            alert('An error occurred while deleting the user. Please check the console for details.');
        }
    }
}
