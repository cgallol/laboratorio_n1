document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    try {
        const response = await fetch('/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        if (response.ok) {
            const { accessToken } = await response.json();
            localStorage.setItem('token', accessToken);
            window.location.href = '/index.html';
        } else {
            alert('Login failed. Please check your credentials or wait for admin approval.');
        }
    } catch (error) {
        console.error('Error during login:', error);
        alert('An error occurred during login. Please check the console for details.');
    }
});
