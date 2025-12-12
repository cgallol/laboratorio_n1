# How to Deploy This Application on OnRender

This guide provides step-by-step instructions for deploying the MQTT web application on the OnRender platform.

## Prerequisites

- A GitHub account.
- An OnRender account.
- The project code pushed to a GitHub repository.

## Deployment Steps

1.  **Create a New Web Service on OnRender:**
    - Log in to your OnRender dashboard.
    - Click the "New +" button and select "Web Service".
    - Connect your GitHub account and select the repository for this project.

2.  **Configure the Web Service:**
    - **Name:** Give your service a unique name (e.g., `mqtt-control-app`).
    - **Region:** Choose a region that is geographically close to you.
    - **Branch:** Select the branch you want to deploy (e.g., `main`).
    - **Runtime:** Select "Node".
    - **Build Command:** `npm install`
    - **Start Command:** `npm start`
    - **Instance Type:** "Free" is sufficient for this application.

3.  **Add Environment Variables:**
    - This is a crucial step for the application's security.
    - Click on the "Environment" tab.
    - Under "Secret Files", click "Add Secret File".
    - **Filename:** `.env`
    - **Contents:**
        ```
        SECRET_KEY=a_very_secret_and_long_key_that_should_not_be_hardcoded
        ```
        **Important:** Replace the value with your own long, random, and secret key.

4.  **Deploy the Application:**
    - Click the "Create Web Service" button.
    - OnRender will automatically start the build and deployment process. You can monitor the progress in the "Events" tab.
    - Once the deployment is complete, your application will be live at the URL provided by OnRender (e.g., `https://your-service-name.onrender.com`).

## Important Notes

-   **Data Persistence:** This application uses a `users.json` file as a simple database. OnRender's free instances have an ephemeral filesystem, which means that the `users.json` file will be **deleted** every time the service is restarted or redeployed. For a production environment, you should consider using a persistent storage solution, such as OnRender's own PostgreSQL or Redis services, or another external database.
-   **First User is Admin:** The first user to register on a fresh deployment (when no `users.json` file exists) will automatically become the administrator.
-   **MQTT Broker:** This application uses a publicly available MQTT broker. For a production environment, it is highly recommended to use a private, secure MQTT broker.
