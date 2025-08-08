<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Document</title>
</head>
<body>
    <form action="post.php" method= "post">
        <label>Quantity: </label><br>
        <input type="text" name = "quantity"><br>
        <input type="text" name = "name" ><br>
         <input type="text" name = "password" ><br>
        <input type="submit" value="total"><br>
    </form>
</body>
</html>

<?php
    $item = "apple";
    $price = 50;
    if (!isset($_POST["quantity"])) {
        echo "Please enter a quantity.";
        exit;
    }
    $quantity = $_POST ["quantity"];
    $total = null;
    $total = $price * $quantity;

    $name = $name = isset($_POST["name"]) ? $_POST["name"] : "No name provided";


    $password = $password = isset($_POST["password"]) ? $_POST["password"] : "No name provided <br>";


    echo "Hello, $name!";
    echo "<br>Your password is: $password";

    echo "The total price for $quantity $item(s) is: $total";
    echo "<br>Thank you for your purchase!";
?>