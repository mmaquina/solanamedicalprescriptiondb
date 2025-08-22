Ensure the scripts are executable:

  chmod +x database_store/scripts/*.sh

Scripts:
- init_db.sh    -> runs mongosh with init_db.js to create collections, validators, indexes, and seed roles
- backup.sh     -> uses mongodump to create a compressed archive of the database
- restore.sh    -> uses mongorestore to restore from a previously created archive
